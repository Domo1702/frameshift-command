import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrivalTracker, arrivalVisitKey, pristineCommunitySpots } from '../lib/arrival-alerts';
import { queuedSpansh } from '../lib/spansh-queue';
import type { Commander, ProviderResult } from '../lib/types';
import type { MiningSpotScan } from '../lib/mining-spots';
import { systemScope } from '../lib/system-workspace';
import { useNow } from './records';
import { notificationSystemKey, emitNotification } from '../lib/notifications';

export function ArrivalAlerts({
  c,
  demo,
  watching,
  spanshEnabled,
  miningSpots,
}: {
  c?: Commander;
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
      let first: ProviderResult | undefined;
      const bodies: unknown[] = [];
      for (let page = 0; page < 20; page++) {
        const result = await queuedSpansh(
          { kind: 'pristine', system: c!.system!.StarSystem, radius: 100, page },
          signal,
        );
        signal.throwIfAborted();
        first ??= result;
        bodies.push(...result.data.results);
        if (
          pristineCommunitySpots(result, c!.system!.StarSystem, Date.now()).length ||
          (page + 1) * 50 >= result.data.count
        )
          break;
      }
      return { ...first!, data: { ...first!.data, results: bodies } };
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
        description: `${o.hge} active journal-confirmed ${o.hge === 1 ? 'signal' : 'signals'}. Signals may expire.`,
        verification: 'journal',
        dedupKey: JSON.stringify(o.eventIds ?? [o.visit, o.hge]),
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
        description: o.potential.join(' · '),
        verification: 'predicted',
        source: 'Faction conditions',
        dedupKey: JSON.stringify([o.visit, o.potential]),
        destination: { module: 'HGE Finder', system: o.system, material: o.potential[0] },
      });
    for (const [pristine, spots] of [
      [true, o.spots],
      [false, o.informationSpots ?? []],
    ] as const) {
      for (const spot of spots) {
        const local = spot.source === 'Mapped';
        void emitNotification({
          ...base,
          category: 'mining',
          severity: pristine && local ? 'high' : local ? 'info' : 'potential',
          title: pristine ? 'Pristine mining hotspot identified' : 'Mining hotspot detected',
          description: `${spot.mineral} · ${spot.count} hotspot${spot.count === 1 ? '' : 's'} · ${pristine ? 'Pristine reserves + known hotspot' : 'Reserve grade unknown'}`,
          site: spot.ring,
          verification: local ? 'journal' : 'community',
          source: local ? 'Live journal' : 'Spansh community report',
          sourceId: spot.key,
          dedupKey: spot.key,
          destination: { module: 'Mining', system: o.system, material: spot.mineral },
        });
      }
    }
  }, [c, active, scope, demo, spanshEnabled, mining.data, miningSpots, now]);
  return null;
}
