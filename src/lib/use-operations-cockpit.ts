import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { operationsControl } from './operations-control';
import { localizedErrorText } from './localized-text';
import { useApp } from './store';
import { useNow } from './use-now';
import type { Commander } from './types';
import {
  activeTarget,
  emptyOperations,
  operationWarning,
  statusTelemetry,
  type CockpitPreferences,
  type OperationKind,
} from './operations';

/** What the cockpit's session controls ask the backend to do. */
export type CockpitAction = 'start' | 'stop' | 'reset' | 'settings';
/** The state one Operations cockpit shows; see {@link useOperationsCockpit}. */
export type OperationsCockpitState = ReturnType<typeof useOperationsCockpit>;

/**
 * The state the mining or combat cockpit shows for commander `c`: the operations record with the session and
 * settings of `kind`, Status telemetry, the recent events in the current ship and system, the banner warning, and
 * `action` for the session controls (its failure is kept in `error`). Re-evaluated every second.
 */
export function useOperationsCockpit(c: Commander | undefined, demo: boolean, kind: OperationKind) {
  const watching = useApp(
    (s) => s.snapshot?.connection.status === 'Watching' && s.snapshot.state.active === c?.id,
  );
  const now = useNow();
  const { error, action } = useCockpitAction(c, demo, kind);
  const ops = c?.operations ?? emptyOperations(),
    prefs = kind === 'mining' ? ops.mining_settings : ops.combat_settings,
    session = ops[kind];
  const telemetry = statusTelemetry(c, watching, demo, now);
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
  return {
    ops,
    prefs,
    session,
    telemetry,
    target: activeTarget(ops, now),
    rows,
    now,
    sessionNow: sessionClock(now, watching && !demo, rows[0]?.timestamp ?? session.started),
    live: watching && !demo,
    warning: !demo && watching ? operationWarning(ops, telemetry, now) : null,
    /** Whether the commander shows `panel` (`loadout`, `activity`, `cargo`, `history`). */
    show: (panel: string) => !prefs.hidden.includes(panel),
    error,
    action,
  };
}
/**
 * The time a session's figures run to: `now` while FrameShift watches the live game, otherwise the latest event in
 * view or the session's start (`latest`), never later than `now`.
 */
function sessionClock(now: number, live: boolean, latest: string | null | undefined) {
  return live ? now : Math.min(now, Date.parse(latest ?? new Date(now).toISOString()));
}
/** Starts, stops or resets the session, or saves its settings; a failure is kept for the screen as `error`. */
function useCockpitAction(c: Commander | undefined, demo: boolean, kind: OperationKind) {
  const { i18n } = useTranslation('combat');
  const [error, setError] = useState('');
  async function action(name: CockpitAction, value?: CockpitPreferences) {
    if (!c) return;
    try {
      await operationsControl(c.id, demo, kind, name, value ?? null);
      setError('');
      return true;
    } catch (e) {
      setError(localizedErrorText(i18n, e));
      return false;
    }
  }
  return { error, action };
}
