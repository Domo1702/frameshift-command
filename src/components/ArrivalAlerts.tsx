import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Gem, Pickaxe, Radar, ShieldCheck, X } from 'lucide-react';
import {
  ArrivalTracker,
  arrivalVisitKey,
  arrivalSystemKey,
  pristineCommunitySpots,
  type ArrivalOpportunity,
  type SystemNotification,
} from '../lib/arrival-alerts';
import { queuedSpansh } from '../lib/spansh-queue';
import type { Commander, ProviderResult } from '../lib/types';
import type { MiningSpotScan } from '../lib/mining-spots';
import { useApp } from '../lib/store';
import { systemScope } from '../lib/system-workspace';
import { useNow } from './records';
import { formatTime } from '../lib/utils';

type Notice = SystemNotification & {
  until: number;
  remaining?: number;
  phase: 'queued' | 'popup' | 'history';
};
const priority = (notice: ArrivalOpportunity) =>
  notice.hge > 0 || notice.spots.length > 0 ? 0 : 1;
function promote(queue: Notice[], visible: boolean, now: number): Notice[] {
  const history = queue
    .filter((n) => n.phase === 'history' || (n.phase === 'popup' && n.until > 0 && n.until <= now))
    .map((n) => (n.phase === 'history' ? n : { ...n, phase: 'history' as const, until: 0 }));
  const displayed = queue.filter((n) => n.phase === 'popup' && (!n.until || n.until > now));
  const pending = queue
    .filter((n) => n.phase === 'queued')
    .sort((a, b) => priority(a) - priority(b) || a.id - b.id);
  const ordered = [...displayed, ...pending].slice(0, 64);
  return [
    ...history,
    ...ordered.map((n, i): Notice =>
      visible
        ? i < 2 && !n.until
          ? { ...n, phase: 'popup', until: now + (n.remaining ?? 3000) }
          : n
        : n.until
          ? { ...n, remaining: n.until - now, until: 0 }
          : n,
    ),
  ];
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
    scope = arrivalSystemKey(c),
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
        phase: 'queued' as const,
        scope,
        observedAt: Date.now(),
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
      if (!enabled || demo || !scope) return old.length ? [] : old;
      if (!watching) {
        const kept = old
          .filter((n) => n.scope === scope)
          .map((n) => (n.phase === 'history' ? n : { ...n, phase: 'history' as const, until: 0 }));
        return JSON.stringify(old) === JSON.stringify(kept) ? old : kept;
      }
      const valid = old
        .filter((n) => n.scope === scope)
        .flatMap((n) => {
          if (n.phase === 'history') return [n];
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
            : n.phase === 'popup'
              ? [{ ...n, phase: 'history' as const, until: 0 }]
              : [];
        });
      const identity = (n: Notice) =>
        JSON.stringify([
          n.eventIds ?? [],
          n.potential ?? [],
          n.spots.map((s) => s.key),
          n.informationSpots?.map((s) => s.key) ?? [],
        ]);
      const fresh = incoming.filter((n) => !valid.some((v) => identity(v) === identity(n)));
      const next = promote([...valid, ...fresh], visible, Date.now());
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
  }, [
    c,
    active,
    enabled,
    watching,
    scope,
    demo,
    spanshEnabled,
    mining.data,
    miningSpots,
    now,
    visible,
  ]);
  useEffect(() => {
    const history =
      enabled && !demo
        ? notices
            .filter((n) => n.scope === scope && n.phase === 'history')
            .map(({ phase: _phase, until: _until, remaining: _remaining, ...notice }) => notice)
        : [];
    useApp.setState({ systemNotifications: history });
  }, [notices, scope, enabled, demo]);
  useEffect(() => {
    useApp.setState({
      arrivalPopupActive:
        active &&
        visible &&
        notices.some((n) => n.scope === scope && n.phase === 'popup' && n.until > 0),
    });
  }, [notices, scope, active, visible]);
  useEffect(
    () => () => {
      useApp.setState({ systemNotifications: [], arrivalPopupActive: false });
    },
    [],
  );
  useEffect(() => {
    const deadlines = notices.filter((n) => n.phase === 'popup' && n.until).map((n) => n.until);
    if (!active || !visible || !deadlines.length) return;
    const timer = setTimeout(
      () => setNotices((old) => promote(old, true, Date.now())),
      Math.max(0, Math.min(...deadlines) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [notices, active, visible]);
  const displayed = notices
    .filter((n) => n.phase === 'popup' && n.until > 0 && n.scope === scope)
    .slice(0, 2);
  if (!active || !visible || !displayed.length) return null;
  function dismiss(id: number) {
    setNotices((old) =>
      promote(
        old.map((n) => (n.id === id ? { ...n, phase: 'history' as const, until: 0 } : n)),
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

export function SystemNotifications({ c, demo }: { c?: Commander; demo: boolean }) {
  const history = useApp((s) => s.systemNotifications),
    enabled = useApp((s) => s.arrivalAlerts);
  const scope = arrivalSystemKey(c);
  const records = enabled && !demo ? history.filter((n) => n.scope === scope) : [];
  if (!records.length) return null;
  return (
    <section className="system-notification-history" aria-label="Current system notifications">
      <div className="system-notification-heading">
        <h2>System notifications</h2>
        <span>{c?.system?.StarSystem} · Until your next system jump</span>
      </div>
      <div className="console-alert-layer arrival-history-layer">
        {[...records].reverse().map((notice) => (
          <ArrivalAlertCard
            key={notice.id}
            opportunity={notice}
            observedAt={notice.observedAt}
            persistent
            dismiss={() => {}}
          />
        ))}
      </div>
    </section>
  );
}

export function ArrivalAlertCard({
  opportunity,
  seconds,
  dismiss,
  persistent = false,
  observedAt,
}: {
  opportunity: ArrivalOpportunity;
  seconds?: number;
  dismiss: () => void;
  persistent?: boolean;
  observedAt?: number;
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
      ? `${opportunity.hge} ${persistent ? 'journal-confirmed' : 'active journal-confirmed'} ${opportunity.hge === 1 ? 'signal' : 'signals'}${persistent ? ' observed' : ''}`
      : `${[...new Set(spots.map((s) => s.mineral))].slice(0, 3).join(' · ')} · ${spots[0]?.ring ?? 'Current system'}`;
  return (
    <section
      className={`arrival-alert-card arrival-compact console-notice ${confirmed ? 'arrival-confirmed' : 'arrival-predicted'}`}
      role={persistent ? 'article' : 'status'}
      aria-live={persistent ? 'off' : 'polite'}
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
              scope: systemScope(
                s.snapshot?.state.commanders[
                  (s.selected && s.snapshot.state.commanders[s.selected]
                    ? s.selected
                    : s.snapshot?.state.active) || ''
                ],
                s.snapshot?.demo ?? true,
              ),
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
            {persistent
              ? ` · Recorded ${formatTime(observedAt ? new Date(observedAt).toISOString() : undefined)}${hge ? ' · Signals may expire' : ''}`
              : ''}
            {confirmed && !hge
              ? ' · Pristine reserves + known hotspot'
              : !predicted && !hge
                ? ' · Pristine reserves not established'
                : ''}
          </small>
        </span>
        <ArrowRight size={16} aria-hidden="true" />
      </button>
      {!persistent && (
        <>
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
        </>
      )}
    </section>
  );
}
