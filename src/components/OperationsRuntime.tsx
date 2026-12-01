import { useEffect, useRef } from 'react';
import type { Commander } from '../lib/types';
import { command } from '../lib/bridge';
import { emitNotification } from '../lib/notifications';
import { operationAlert, miningCargoAlert } from '../lib/operations-alerts';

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
  const cache = useRef({
    scope: '',
    seen: new Set<string>(),
    cooldowns: new Map<string, number>(),
    cargoHigh: false,
  });
  useEffect(() => {
    const scope = `${c?.id}:${demo}:${watching}:${active}`,
      state = cache.current;
    const rows = c?.operations?.recent ?? [];
    if (state.scope !== scope) {
      state.scope = scope;
      state.seen = new Set(rows.map((r) => r.id));
      state.cooldowns.clear();
      state.cargoHigh = !!c && !!miningCargoAlert(c, watching, demo);
      return;
    }
    if (!c || demo || !watching || !active) return;
    const now = Date.now();
    const cargo = miningCargoAlert(c, watching, demo, now);
    if (cargo && !state.cargoHigh && now - (state.cooldowns.get('cargo') ?? 0) >= 30000) {
      state.cooldowns.set('cargo', now);
      const p = c.operations!.mining_settings;
      if (p.notifications) void emitNotification(cargo);
      // WHY: an announcement that fails to queue is dropped; the voice engine reports its own errors in Settings.
      else if (p.speech) void command('voice_enqueue', { event: cargo }).catch(() => {});
    }
    state.cargoHigh = !!cargo;
    for (const row of [...rows].reverse()) {
      if (state.seen.has(row.id)) continue;
      state.seen.add(row.id);
      const event = operationAlert(c, row, now);
      if (!event) continue;
      const key = event.operation!.kind;
      if (now - (state.cooldowns.get(key) ?? 0) < 30000) continue;
      state.cooldowns.set(key, now);
      const prefs =
        event.category === 'mining' ? c.operations!.mining_settings : c.operations!.combat_settings;
      if (prefs.notifications) void emitNotification(event);
      // WHY: see the cargo announcement above; a failed queue drops this one announcement only.
      else if (prefs.speech) void command('voice_enqueue', { event }).catch(() => {});
    }
    state.seen = new Set(rows.map((r) => r.id));
  }, [c, demo, watching, active]);
  return null;
}
