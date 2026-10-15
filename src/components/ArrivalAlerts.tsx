import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Gem, Pickaxe, Radar, ShieldCheck, X } from 'lucide-react';
import {
  ArrivalTracker,
  arrivalVisitKey,
  pristineCommunitySpots,
  type ArrivalOpportunity,
} from '../lib/arrival-alerts';
import { queuedSpansh } from '../lib/spansh-queue';
import type { Commander, ProviderResult } from '../lib/types';
import type { MiningSpotScan } from '../lib/mining-spots';
import { useApp } from '../lib/store';
import { useNow } from './records';

type Notice = ArrivalOpportunity & { id: number; until: number; remaining?: number };
const priority = (notice: ArrivalOpportunity) =>
  notice.hge > 0 || notice.spots.length > 0 ? 0 : 1;
function promote(queue: Notice[], visible: boolean, now: number): Notice[] {
  const valid = queue.filter((n) => !n.until || n.until > now);
  const displayed = valid.filter((n) => n.until > 0);
  const pending = valid
    .filter((n) => !n.until)
    .sort((a, b) => priority(a) - priority(b) || a.id - b.id);
  const ordered = [...displayed, ...pending].slice(0, 64);
  return ordered.map((n, i) =>
    visible
      ? i < 2 && !n.until
        ? { ...n, until: now + (n.remaining ?? 3000) }
        : n
      : n.until
        ? { ...n, remaining: n.until - now, until: 0 }
        : n,
  );
}
export function ArrivalAlerts({
  c,
  demo,
  watching,
  enabled,
  spanshEnabled,
  miningSpots,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
  miningSpots?: MiningSpotScan;
}) {
  const tracker = useRef(new ArrivalTracker()),
    sequence = useRef(0);
  const [armedVisit, setArmedVisit] = useState('');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  const now = useNow(),
    key = arrivalVisitKey(c),
    active = enabled && watching && !demo;
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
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
  useEffect(() => {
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
    const incoming: Notice[] = [],
      opportunity = result.opportunity;
    if (opportunity) {
      const base = {
        visit: opportunity.visit,
        system: opportunity.system,
        until: 0,
        hge: 0,
        spots: [],
        potential: [],
        informationSpots: [],
      };
      if (opportunity.hge)
        incoming.push({
          ...base,
          id: ++sequence.current,
          hge: opportunity.hge,
          eventIds: opportunity.eventIds,
        });
      if (opportunity.spots.length)
        incoming.push({ ...base, id: ++sequence.current, spots: opportunity.spots });
      if (opportunity.potential?.length)
        incoming.push({ ...base, id: ++sequence.current, potential: opportunity.potential });
      if (opportunity.informationSpots?.length)
        incoming.push({
          ...base,
          id: ++sequence.current,
          informationSpots: opportunity.informationSpots,
        });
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
          const informationSpots = (n.informationSpots ?? []).filter((s) =>
            result.current.informationSpots?.some(
              (v) => v.ring === s.ring && v.mineral === s.mineral,
            ),
          );
          const potential = (n.potential ?? []).filter((m) => result.current.potential.includes(m));
          return hge || spots.length || informationSpots.length || potential.length
            ? [{ ...n, hge, spots, informationSpots, potential }]
            : [];
        });
      const next = promote([...valid, ...incoming], visible, Date.now());
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
  }, [c, active, demo, spanshEnabled, mining.data, miningSpots, now, visible]);
  useEffect(() => {
    const deadlines = notices.filter((n) => n.until).map((n) => n.until);
    if (!active || !visible || !deadlines.length) return;
    const timer = setTimeout(
      () => setNotices((old) => promote(old, true, Date.now())),
      Math.max(0, Math.min(...deadlines) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [notices, active, visible]);
  const displayed = notices.filter((n) => n.until > 0 && n.visit === key).slice(0, 2);
  if (!active || !visible || !displayed.length) return null;
  function dismiss(id: number) {
    setNotices((old) =>
      promote(
        old.filter((n) => n.id !== id),
        visible,
        Date.now(),
      ),
    );
  }
  return (
    <div
      className="arrival-alert-layer console-alert-layer"
      aria-label="System discovery notifications"
    >
      {displayed.map((notice) => (
        <ArrivalAlertCard
          key={notice.id}
          opportunity={notice}
          seconds={Math.max(1, Math.min(3, Math.ceil((notice.until - now) / 1000)))}
          dismiss={() => dismiss(notice.id)}
        />
      ))}
    </div>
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
  const navigate = useApp((s) => s.setPage);
  const predicted = !!opportunity.potential?.length,
    hge = opportunity.hge > 0;
  const confirmed = hge || opportunity.spots.length > 0;
  const spots = opportunity.spots.length ? opportunity.spots : (opportunity.informationSpots ?? []);
  const title = predicted
    ? 'Potential HGE materials'
    : hge
      ? 'High Grade Emissions confirmed'
      : confirmed
        ? 'Pristine mining hotspot identified'
        : 'Mining hotspot detected';
  const classification = predicted
    ? 'Predicted'
    : hge || spots.some((s) => s.source === 'Mapped')
      ? 'Journal Confirmed'
      : 'Community Reported';
  const Icon = predicted ? Radar : hge ? ShieldCheck : confirmed ? Gem : Pickaxe;
  const page = predicted || hge ? 'HGE Finder' : 'Mining';
  const description = predicted
    ? opportunity.potential!.join(' · ')
    : hge
      ? `${opportunity.hge} active journal-confirmed ${opportunity.hge === 1 ? 'signal' : 'signals'}`
      : `${[...new Set(spots.map((s) => s.mineral))].slice(0, 3).join(' · ')} · ${spots[0]?.ring ?? 'Current system'}`;
  return (
    <section
      className={`arrival-alert-card arrival-compact console-notice ${confirmed ? 'arrival-confirmed' : 'arrival-predicted'}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={title}
      data-alert-kind={
        hge
          ? 'hge-confirmed'
          : predicted
            ? 'hge-info'
            : confirmed
              ? 'mining-pristine'
              : 'mining-info'
      }
    >
      <button
        className="arrival-notice-open"
        onClick={() => {
          const material = predicted ? opportunity.potential?.[0] : spots[0]?.mineral;
          useApp.setState((s) => ({
            discoveryRequest: {
              serial: (s.discoveryRequest?.serial ?? 0) + 1,
              page,
              system: opportunity.system,
              material,
              confirmed,
            },
            ...(page === 'HGE Finder' ? { hgeMaterial: predicted ? material : undefined } : {}),
          }));
          navigate(page);
          dismiss();
        }}
        title={`Open ${page} for ${opportunity.system}`}
      >
        <Icon className="arrival-compact-icon" size={26} aria-hidden="true" />
        <span className="arrival-compact-content">
          <strong>{title}</strong>
          <span>{description}</span>
          <small>
            {opportunity.system} · {classification}
            {confirmed && !hge
              ? ' · Pristine reserves + known hotspot'
              : !predicted && !hge
                ? ' · Pristine reserves not established'
                : ''}
          </small>
        </span>
        <ArrowRight size={16} aria-hidden="true" />
      </button>
      <span className="arrival-compact-seconds" aria-hidden="true">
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
  );
}
