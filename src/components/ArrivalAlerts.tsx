import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Gem, Radar, X } from 'lucide-react';
import {
  ArrivalTracker,
  arrivalVisitKey,
  pristineCommunitySpots,
  type ArrivalOpportunity,
} from '../lib/arrival-alerts';
import { queuedSpansh } from '../lib/spansh-queue';
import type { Commander, ProviderResult } from '../lib/types';
import { useNow } from './records';

export function ArrivalAlerts({
  c,
  demo,
  watching,
  enabled,
  spanshEnabled,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
}) {
  const tracker = useRef(new ArrivalTracker());
  const [armedVisit, setArmedVisit] = useState('');
  const [notices, setNotices] = useState<(ArrivalOpportunity & { id: number; until: number })[]>(
    [],
  );
  const sequence = useRef(0);
  const now = useNow();
  const key = arrivalVisitKey(c);
  const active = enabled && watching && !demo;
  const mining = useQuery({
    queryKey: ['arrival-pristine', key, spanshEnabled, active],
    enabled: active && spanshEnabled && !!key && armedVisit === key,
    queryFn: async ({ signal }) => {
      let first: ProviderResult | undefined;
      const bodies: unknown[] = [];
      // Existing page bounds; stop as soon as the arrival has a mapped opportunity.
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
  useEffect(() => {
    const result = tracker.current.inspect(
      c,
      active,
      demo,
      Date.now(),
      spanshEnabled ? mining.data : undefined,
    );
    setArmedVisit(tracker.current.armed ? result.key : '');
    const incoming: (ArrivalOpportunity & { id: number; until: number; potential: string[] })[] =
      [];
    const opportunity = result.opportunity;
    if (opportunity) {
      const base = {
        visit: opportunity.visit,
        system: opportunity.system,
        until: 0,
        potential: [] as string[],
      };
      if (opportunity.potential?.length)
        incoming.push({
          ...base,
          id: ++sequence.current,
          potential: opportunity.potential,
          hge: 0,
          spots: [],
        });
      if (opportunity.hge)
        incoming.push({ ...base, id: ++sequence.current, hge: opportunity.hge, spots: [] });
      if (opportunity.spots.length)
        incoming.push({ ...base, id: ++sequence.current, hge: 0, spots: opportunity.spots });
    }
    setNotices((old) => {
      if (!active) return old.length ? [] : old;
      const valid = old
        .filter((n) => n.visit === result.key)
        .flatMap((n) => {
          const hge = result.current.hge ? n.hge : 0;
          const spots = n.spots.filter((s) =>
            result.current.spots.some((v) => v.ring === s.ring && v.mineral === s.mineral),
          );
          const potential = (n.potential ?? []).filter((m) =>
            (result.current.potential ?? []).includes(m),
          );
          return hge || spots.length || potential.length ? [{ ...n, hge, spots, potential }] : [];
        });
      valid.push(...incoming);
      if (valid[0] && !valid[0].until) valid[0] = { ...valid[0], until: Date.now() + 3000 };
      return valid.length === old.length &&
        valid.every(
          (n, i) =>
            n.id === old[i].id &&
            n.until === old[i].until &&
            n.hge === old[i].hge &&
            n.spots.length === old[i].spots.length &&
            n.potential?.length === old[i].potential?.length,
        )
        ? old
        : valid;
    });
  }, [c, active, demo, spanshEnabled, mining.data, now]);
  const notice = notices[0];
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () =>
        setNotices((current) => {
          if (current[0]?.id !== notice.id) return current;
          const next = current.slice(1);
          if (next[0]) next[0] = { ...next[0], until: Date.now() + 3000 };
          return next;
        }),
      Math.max(0, notice.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [notice?.id]);
  if (!notice || !active || notice.visit !== key) return null;
  return (
    <ArrivalAlertCard
      key={notice.id}
      opportunity={notice}
      seconds={Math.max(1, Math.min(3, Math.ceil((notice.until - now) / 1000)))}
      dismiss={() =>
        setNotices((old) => {
          const next = old.slice(1);
          if (next[0]) next[0] = { ...next[0], until: Date.now() + 3000 };
          return next;
        })
      }
    />
  );
}

export function ArrivalAlertCard({
  opportunity,
  seconds,
  dismiss,
}: {
  opportunity: ArrivalOpportunity;
  seconds: number;
  dismiss: () => void;
}) {
  const predicted = !!opportunity.potential?.length;
  const hge = opportunity.hge > 0;
  const minerals = [...new Set(opportunity.spots.map((s) => s.mineral))];
  const title = predicted
    ? 'Potential HGE materials'
    : hge
      ? 'High Grade Emissions confirmed'
      : 'Pristine hotspot confirmed';
  return (
    <div className="arrival-alert-layer">
      <section
        className={`arrival-alert-card arrival-compact ${predicted ? 'arrival-predicted' : 'arrival-confirmed'}`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label={title}
      >
        <div className="arrival-compact-icon" aria-hidden="true">
          {predicted || hge ? <Radar size={30} /> : <Gem size={30} />}
        </div>
        <div className="arrival-compact-content">
          <h2>{title}</h2>
          <p>
            {predicted
              ? opportunity.potential!.join(' · ')
              : hge
                ? `${opportunity.hge} active journal-confirmed ${opportunity.hge === 1 ? 'signal' : 'signals'}`
                : `${minerals.slice(0, 3).join(' · ')}${minerals.length > 3 ? ` +${minerals.length - 3}` : ''} · ${opportunity.spots[0].ring}`}
          </p>
          <small>
            {opportunity.system} ·{' '}
            {predicted
              ? 'Based on system conditions'
              : hge
                ? 'Live journal evidence'
                : opportunity.spots.some((s) => s.source === 'Mapped')
                  ? 'Mapped hotspot and pristine reserves'
                  : 'Reported hotspot and pristine reserves'}
          </small>
        </div>
        <span className="arrival-alert-badge">{predicted ? 'Predicted' : 'Confirmed'}</span>
        <span className="arrival-compact-seconds" aria-live="off">
          {seconds}s
        </span>
        <button
          className="arrival-alert-close"
          type="button"
          aria-label="Dismiss arrival alert"
          onClick={dismiss}
        >
          <X size={16} />
        </button>
        <div className="arrival-compact-progress" aria-hidden="true">
          <i />
        </div>
      </section>
    </div>
  );
}
