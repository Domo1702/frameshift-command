import { useEffect, useRef, useState } from 'react';
import { command } from '../lib/bridge';
import {
  emitNotification,
  notificationSystemKey,
  type NotificationInput,
} from '../lib/notifications';
import {
  carrierFuel,
  currentRoute,
  routeTotals,
  scheduleStatus,
  tritiumBudget,
  type NavigationEvent,
} from '../lib/navigation-plan';
import type { Commander, JournalRecord } from '../lib/types';
import { fnv1a32 } from '../lib/utils';
export function navigationAlert(c: Commander, row: JournalRecord): NotificationInput {
  const kind = row.kind as NavigationEvent,
    s = c.navigation!.settings;
  return {
    id: `navigation:${c.id}:${fnv1a32(String(row.id))}`,
    scope: `live:${c.id}`,
    category: 'navigation',
    severity: ['fsd', 'fuel', 'deviated'].includes(kind) ? 'high' : 'info',
    title: row.title,
    description: row.description,
    timestamp: row.timestamp,
    source: 'Navigation guidance',
    sourceId: String(row.id).slice(0, 900),
    dedupKey: String(row.id).slice(0, 800),
    system: c.system?.StarSystem,
    systemKey: notificationSystemKey(c),
    verification:
      row.verification === 'unknown' || ['calculated', 'fuel', 'approaching'].includes(kind)
        ? 'unknown'
        : 'journal',
    relevance: 'commander',
    destination: { module: 'Navigation' },
    navigation: { kind, speech: !!s.voice[kind] },
    delivery: { app: !!s.notifications[kind], game: !!s.game[kind] },
  };
}
export function NavigationRuntime({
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
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const cache = useRef({
    scope: '',
    seen: new Set<string>(),
    cooldowns: new Map<string, number>(),
    low: false,
  });
  useEffect(() => {
    const state = cache.current,
      n = c?.navigation,
      scope = `${c?.id}:${demo}:${watching}:${active}`,
      rows = n?.notices ?? [];
    if (state.scope !== scope) {
      state.scope = scope;
      state.seen = new Set(rows.map((r) => r.id));
      state.cooldowns.clear();
      state.low = false;
      return;
    }
    if (!c || !n || demo || !watching || !active) return;
    const route = currentRoute(n),
      pending = [...rows].reverse();
    if (route) {
      const schedule = scheduleStatus(n, route, now);
      if (schedule?.seconds != null && schedule.seconds > 0 && schedule.seconds <= 60)
        pending.push({
          id: `approaching:${route.id}:${n.telemetry?.schedule?.timestamp}`,
          kind: 'approaching',
          timestamp: new Date(now).toISOString(),
          title: 'Carrier departure approaching',
          description: schedule.label,
        });
      const fuel = carrierFuel(n, now),
        required = routeTotals(route, n.settings).fuel,
        budget = tritiumBudget(
          required,
          fuel.tank ?? null,
          n.settings.cargo_tritium ?? null,
          n.settings.reserve,
        ),
        low = route.kind === 'carrier' && !fuel.stale && (budget.deficit ?? 0) > 0;
      if (low && !state.low)
        pending.push({
          id: `fuel:${route.id}:${route.next}:${n.settings.values_at}:${fuel.at}`,
          kind: 'fuel',
          timestamp: new Date(now).toISOString(),
          title: 'Insufficient recorded Tritium',
          description: `Estimated deficit: ${budget.deficit?.toFixed(0)} t including reserve`,
        });
      state.low = low;
    }
    for (const row of pending) {
      if (state.seen.has(row.id)) continue;
      state.seen.add(row.id);
      const kind = row.kind as NavigationEvent;
      if (
        now - Date.parse(row.timestamp) > 10000 ||
        Date.parse(row.timestamp) > now + 2000 ||
        now - (state.cooldowns.get(kind) ?? 0) < 10000
      )
        continue;
      const event = navigationAlert(c, row);
      state.cooldowns.set(kind, now);
      if (n.settings.notifications[kind] || n.settings.game[kind]) void emitNotification(event);
      // WHY: an announcement that fails to queue is dropped; the voice engine reports its own errors in Settings.
      else if (n.settings.voice[kind]) void command('voice_enqueue', { event }).catch(() => {});
    }
    if (state.seen.size > 500) state.seen = new Set([...state.seen].slice(-250));
  }, [c, demo, watching, active, now]);
  return null;
}
