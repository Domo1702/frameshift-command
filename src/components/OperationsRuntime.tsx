import { useEffect, useRef } from 'react';
import type { Commander } from '../lib/types';
import { command } from '../lib/bridge';
import { emitNotification } from '../lib/notifications';
import { alertNotification } from '../lib/operations-alerts';

/**
 * Delivers the mining and combat alerts the backend decided (`operations.alerts`). The backend owns the rules,
 * thresholds, cooldowns and allowed channels; this only shows each new alert once, or speaks it.
 */
export function OperationsRuntime({
  c,
  demo,
  watching,
  active,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
  active: boolean;
}) {
  const cache = useRef({ scope: '', seen: new Set<string>() });
  useEffect(() => {
    const scope = `${c?.id}:${demo}:${watching}:${active}`,
      state = cache.current,
      alerts = c?.operations?.alerts ?? [];
    if (state.scope !== scope) {
      // Alerts already present when the screen (re)starts are history, not news.
      state.scope = scope;
      state.seen = new Set(alerts.map((a) => a.id));
      return;
    }
    if (!c || demo || !watching || !active) return;
    for (const alert of [...alerts].reverse()) {
      if (state.seen.has(alert.id)) continue;
      state.seen.add(alert.id);
      const event = alertNotification(c, alert);
      if (alert.popup) void emitNotification(event);
      // WHY: an announcement that fails to queue is dropped; the voice engine reports its own errors in Settings.
      else if (alert.speech) void command('voice_enqueue', { event }).catch(() => {});
    }
  }, [c, demo, watching, active]);
  return null;
}
