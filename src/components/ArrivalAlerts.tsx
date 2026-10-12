import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Gem, Radar, RadioTower, X } from 'lucide-react';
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
  const [notice, setNotice] = useState<(ArrivalOpportunity & { id: number; until: number }) | null>(
    null,
  );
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
    if (result.opportunity) {
      const start = Date.now();
      setNotice({ ...result.opportunity, id: start, until: start + 5000 });
    } else {
      setNotice((current) => {
        if (!current) return current;
        if (!active || current.visit !== result.key) return null;
        const hge = result.current.hge ? current.hge : 0;
        const spots = current.spots.filter((spot) =>
          result.current.spots.some(
            (valid) => valid.ring === spot.ring && valid.mineral === spot.mineral,
          ),
        );
        if (!hge && !spots.length) return null;
        return hge === current.hge && spots.length === current.spots.length
          ? current
          : { ...current, hge, spots };
      });
    }
  }, [c, active, demo, spanshEnabled, mining.data, now]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => setNotice((current) => (current?.id === notice.id ? null : current)),
      Math.max(0, notice.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [notice?.id]);
  if (!notice || !active || notice.visit !== key) return null;
  return (
    <ArrivalAlertCard
      key={notice.id}
      opportunity={notice}
      seconds={Math.max(1, Math.min(5, Math.ceil((notice.until - now) / 1000)))}
      dismiss={() => setNotice(null)}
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
  const minerals = [...new Set(opportunity.spots.map((s) => s.mineral))];
  const rings = [...new Set(opportunity.spots.map((s) => s.ring))];
  const count = opportunity.spots.reduce((n, s) => n + s.count, 0);
  const mapped = opportunity.spots.some((s) => s.source === 'Mapped');
  return (
    <div className="arrival-alert-layer">
      <section
        className="arrival-alert-card"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label="Confirmed system opportunities"
      >
        <button
          className="arrival-alert-close"
          type="button"
          aria-label="Dismiss arrival alert"
          onClick={dismiss}
        >
          <X size={18} />
        </button>
        <div className="arrival-alert-beacon" aria-hidden="true">
          <Radar size={30} strokeWidth={1.3} />
        </div>
        <div className="arrival-alert-eyebrow">SYSTEM OPPORTUNITIES</div>
        <h2>{opportunity.system}</h2>
        <p className="arrival-alert-caption">
          {opportunity.hge && opportunity.spots.length
            ? 'Signals and pristine resources in this system.'
            : opportunity.hge
              ? 'High Grade Emissions confirmed.'
              : 'Mapped hotspots in pristine reserves.'}
        </p>
        <div className="arrival-alert-events">
          {opportunity.hge > 0 && (
            <div className="arrival-alert-event arrival-hge-event">
              <RadioTower size={19} />
              <div>
                <strong>High Grade Emissions</strong>
                <small>
                  {opportunity.hge} active journal-confirmed{' '}
                  {opportunity.hge === 1 ? 'signal' : 'signals'}
                </small>
              </div>
              <span className="arrival-alert-badge">Confirmed</span>
            </div>
          )}
          {opportunity.spots.length > 0 && (
            <div className="arrival-alert-event">
              <Gem size={19} />
              <div>
                <strong>Pristine mining hotspots</strong>
                <small>
                  {minerals.slice(0, 3).join(' · ')}
                  {minerals.length > 3 ? ` +${minerals.length - 3}` : ''}
                </small>
                <small>
                  {opportunity.spots[0].ring}
                  {rings.length > 1 ? ` +${rings.length - 1} rings` : ''} · {count}{' '}
                  {count === 1 ? 'hotspot' : 'hotspots'}
                </small>
              </div>
              <span
                className="arrival-alert-badge"
                title={
                  mapped
                    ? 'Mapped in your journal, with pristine ring reserves recorded by Scan.'
                    : 'Actual mapped hotspot counts and pristine reserves in a current-system community report.'
                }
              >
                {mapped ? 'Mapped' : 'Reported'}
              </span>
            </div>
          )}
        </div>
        <div className="arrival-alert-timer" aria-live="off">
          <div className="arrival-alert-dial" aria-hidden="true">
            <span>{seconds}</span>
          </div>
          <span>Auto-dismiss in {seconds}s</span>
        </div>
      </section>
    </div>
  );
}
