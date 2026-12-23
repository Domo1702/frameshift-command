import { useLayoutEffect, useRef, useState } from 'react';
import { spanshResults, spanshRows } from '../lib/spansh';
import { useQuery } from '@tanstack/react-query';
import { ArrivalTracker, arrivalVisitKey, pristineCommunitySpots } from '../lib/arrival-alerts';
import { queuedSpansh } from '../lib/spansh-queue';
import type { Commander, ProviderResult } from '../lib/types';
import type { MiningSpotScan } from '../lib/mining-spots';
import { systemScope } from '../lib/system-workspace';
import { useNow } from '../lib/use-now';
import { notificationSystemKey, emitNotification } from '../lib/notifications';
import { miningBodyNotifications } from '../lib/mining-notifications';

export function ArrivalAlerts({
  c,
  demo,
  watching,
  spanshEnabled,
  miningSpots,
}: {
  c?: Commander | undefined;
  demo: boolean;
  watching: boolean;
  enabled?: boolean;
  spanshEnabled: boolean;
  miningSpots?: MiningSpotScan;
}) {
  const tracker = useRef(new ArrivalTracker()),
    [armedVisit, setArmedVisit] = useState('');
  const now = useNow(),
    key = arrivalVisitKey(c),
    scope = systemScope(c, demo),
    active = watching && !demo;
  // Reuse the app's consent-gated mining searches. The fallback supports standalone consumers.
  const mining = useQuery({
    queryKey: ['arrival-pristine', key, spanshEnabled, active],
    enabled: active && spanshEnabled && !miningSpots && !!key && armedVisit === key,
    queryFn: async ({ signal }) => {
      const system = c?.system?.StarSystem ?? '';
      let first: ProviderResult | undefined;
      const bodies: unknown[] = [];
      for (let page = 0; page < 20; page++) {
        const result = await queuedSpansh({ kind: 'pristine', system, radius: 100, page }, signal);
        signal.throwIfAborted();
        first ??= result;
        bodies.push(...spanshRows(result));
        if (
          pristineCommunitySpots(result, system, Date.now()).length ||
          (page + 1) * 50 >= (spanshResults(result)?.count ?? 0)
        )
          break;
      }
      if (!first) throw new Error('No Spansh answer'); // The first page always runs.
      return { ...first, data: { ...first.data, results: bodies } };
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 60000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useLayoutEffect(() => {
    const reports =
      spanshEnabled && miningSpots && miningSpots.origin === c?.system?.StarSystem
        ? miningSpots.rows.flatMap((row) => (row.result ? [row.result] : []))
        : [];
    const result = tracker.current.inspect(
      c,
      active,
      demo,
      Date.now(),
      spanshEnabled && !miningSpots ? mining.data : undefined,
      reports,
    );
    setArmedVisit(tracker.current.armed ? result.key : '');
    const o = result.opportunity;
    if (!o) return;
    const base = {
      scope,
      system: o.system,
      systemKey: notificationSystemKey(c),
      timestamp: new Date().toISOString(),
      source: 'Live journal',
      sourceId: o.visit,
    };
    if (o.hge)
      void emitNotification({
        ...base,
        category: 'hge',
        severity: 'high',
        title: 'High Grade Emissions confirmed',
        localizedCopy: {
          title: 'events.hgeConfirmed',
          detail: { key: 'events.hgeActive', values: { value: o.hge } },
        },
        description: `${o.hge} active journal-confirmed ${o.hge === 1 ? 'signal' : 'signals'}. Signals may expire.`,
        verification: 'journal',
        dedupKey: JSON.stringify(o.eventIds ?? [o.visit, o.hge]),
        hgeSignals: {
          active: o.hge,
          expiresAt: Object.values(c?.signals ?? {})
            .filter((s) => s.USSType === '$USS_Type_VeryValuableSalvage;')
            .map((s) => Date.parse(s.evidence?.expires_at ?? ''))
            .filter((t) => Number.isFinite(t) && t > Date.now())
            .sort((a, b) => a - b)[0],
        },
        expiresAt: Math.min(
          ...Object.values(c?.signals ?? {})
            .filter((s) => s.USSType === '$USS_Type_VeryValuableSalvage;')
            .map((s) => Date.parse(s.evidence?.expires_at ?? ''))
            .filter(Number.isFinite),
          Date.now() + 120000,
        ),
        destination: { module: 'HGE Finder', system: o.system },
      });
    if (o.potential?.length)
      void emitNotification({
        ...base,
        category: 'hge',
        severity: 'potential',
        title: 'Potential HGE materials',
        localizedCopy: { title: 'events.hgePotential' },
        description: o.potential.join(' · '),
        verification: 'predicted',
        source: 'Faction conditions',
        dedupKey: JSON.stringify([o.visit, o.potential]),
        destination: { module: 'HGE Finder', system: o.system, material: o.potential[0] },
      });
    for (const group of miningBodyNotifications(result.current, o)) {
      void emitNotification({
        ...base,
        ...group,
        category: 'mining',
        destination: {
          module: 'Mining',
          system: o.system,
          material: group.miningFindings?.[0]?.material,
        },
      });
    }
  }, [c, active, scope, demo, spanshEnabled, mining.data, miningSpots, now]);
  return null;
}
