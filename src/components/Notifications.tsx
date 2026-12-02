import { isOneOf } from '../lib/closed-sets';
import { StudioModal } from './studio/StudioModal';
import { DiscoveryWindow } from './DiscoveryWindow';
import { explorerIndex } from '../lib/explorer';
import { isExobiologyOpportunity } from '../lib/dashboard-exobiology';
import { useEffect, useLayoutEffect, useRef, useState, createElement, useEffectEvent } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  Leaf,
  Dna,
  Globe2,
  BookOpen,
  MountainSnow as Volcano,
  Pickaxe,
  Radar,
  Orbit,
  X,
  Check,
  ArrowRight,
  Bell,
  Swords,
  Compass,
} from 'lucide-react';
import { desktop } from '../lib/bridge';
import { useApp } from '../lib/store';
import { systemScope } from '../lib/system-workspace';
import {
  loadExplorerWorkspace,
  saveExplorerWorkspace,
  useExplorerWorkspace,
} from '../lib/explorer-workspace';
import { loadPowerWorkspace, updatePowerWorkspace } from '../lib/powerplay-workspace';
import {
  notificationSystemKey,
  loadNotifications,
  notificationManager as manager,
  useNotifications,
  updateNotificationSettings,
  refreshOverlayStatus,
  emitNotification,
  notificationBeep,
  notificationCategories,
  notificationDurations,
  notificationLocations,
  overlayPositions,
  overlaySizes,
  type NotificationEvent,
  type NotificationRecord,
  type NotificationCurrent,
  type NotificationSettings,
  type OverlayStatus,
  overlayReady,
  presentOnOverlay,
  readOverlayStatus,
} from '../lib/notifications';
import type { Commander } from '../lib/types';
import '../notifications.css';
import '../discovery-panels.css';

import {
  notificationTone,
  notificationEvidence,
  notificationLocation,
  remainingSignalTime,
  notificationDescription,
} from '../lib/notification-presentation';

const names = {
  exobiology: 'Exobiology',
  mining: 'Mining',
  hge: 'HGE',
  powerplay: 'Powerplay',
  combat: 'Combat',
  navigation: 'Navigation',
};
const icons = {
  exobiology: Dna,
  mining: Pickaxe,
  hge: Radar,
  powerplay: Orbit,
  combat: Swords,
  navigation: Compass,
};
const verification = {
  predicted: 'Predicted',
  community: 'Community reported',
  journal: 'Journal confirmed',
  unknown: 'Unverified',
  test: 'Test notification',
};
const verificationLabel = (event: NotificationEvent) =>
  event.miningFindings && new Set(event.miningFindings.map((f) => f.source)).size > 1
    ? 'Mixed evidence · see resources'
    : verification[event.verification];
function noticeIcon(event: NotificationEvent) {
  if (event.category !== 'exobiology') return icons[event.category];
  if (
    event.estimatedValue?.basis === 'cartographic' ||
    /terraform|valuable body/i.test(event.title)
  )
    return Globe2;
  if (/geological/i.test(event.title)) return Volcano;
  if (/codex/i.test(event.title)) return BookOpen;
  return Dna;
}
function HgeTime({ event }: { event: NotificationEvent }) {
  const [now, setNow] = useState(() => Date.now());
  const expiry = event.hgeSignals?.expiresAt;
  useEffect(() => {
    if (expiry == null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiry]);
  return expiry != null && Number.isFinite(expiry) ? (
    <p className="notification-signal-time">Time remaining: {remainingSignalTime(expiry, now)}</p>
  ) : null;
}
function MiningFindings({
  event,
  compact = false,
  overlay = false,
}: {
  event: NotificationEvent;
  compact?: boolean;
  overlay?: boolean;
}) {
  const findings = event.miningFindings;
  if (!findings?.length) return null;
  return (
    <span className="notification-mining-findings">
      {(compact ? findings.slice(0, 1) : findings).map((f) => (
        <span key={`${f.ring}:${f.material}`}>
          <strong>
            {f.material} ×{f.count}
          </strong>{' '}
          · {f.ring}
          <small>
            {f.pristine ? 'Pristine reserves' : 'Reserve grade unknown'}
            {!overlay &&
              ` · ${f.source === 'journal' ? 'Journal confirmed' : 'Community reported'}`}
          </small>
        </span>
      ))}
      {compact && findings.length > 1 && (
        <span>+{findings.length - 1} more resources in the dashboard card</span>
      )}
    </span>
  );
}
function SampleCollectionCard({
  event,
  overlay,
  close,
  open,
  leaving,
  sample,
}: {
  event: NotificationEvent;
  overlay: boolean;
  close?: () => void;
  open?: () => void;
  leaving: boolean;
  sample: NonNullable<NotificationEvent['sampleCollection']>;
}) {
  const base = event.estimatedValue?.basis === 'organic' ? event.estimatedValue.credits : undefined;
  const value = (n?: number) => (n == null ? 'Unknown' : `${n.toLocaleString()} Cr`);
  return (
    <section
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={event.test ? 'Test sample collection' : event.title}
      data-notification-id={event.id}
      data-category="exobiology"
      data-tone={notificationTone(event)}
      className={`unified-notice collection-notice ${leaving ? 'leaving' : ''}`}
    >
      <Dna className="unified-notice-icon" aria-hidden="true" />
      <div className="unified-notice-content">
        <h2 title={sample.name}>{sample.name}</h2>
        <div className="collection-heading">
          <small>
            {event.test
              ? 'TEST · SAMPLE COLLECTION'
              : sample.complete
                ? 'ANALYSIS COMPLETE'
                : 'SAMPLE COLLECTED'}
          </small>
          <strong className="collection-progress">{sample.progress ?? '?'} / 3</strong>
        </div>
        <p
          className="collection-location"
          title={[event.system, event.body].filter(Boolean).join(' · ')}
        >
          {notificationLocation(event) || 'Body not recorded'}
        </p>
        <div className="collection-values">
          <div>
            <small>Estimated base</small>
            <strong>{value(base)}</strong>
          </div>
          <div>
            <small>With first-logged bonus*</small>
            <strong>{value(base == null ? undefined : base * 5)}</strong>
          </div>
        </div>
        {Number.isFinite(sample.separationMetres) && (
          <p className="collection-separation">Sample separation: {sample.separationMetres} m</p>
        )}
        <p className="collection-caveat">
          * Conditional 5× total · eligibility unverified · paid after analysis and sale.
        </p>
        {!overlay && open && (
          <button onClick={open} className="notification-open">
            Open details <ArrowRight size={12} />
          </button>
        )}
      </div>
      {!overlay && close && (
        <button className="notification-close" aria-label="Dismiss popup" onClick={close}>
          <X size={16} />
        </button>
      )}
    </section>
  );
}
export function NotificationCard({
  event,
  overlay = false,
  close,
  open,
  leaving = false,
}: {
  event: NotificationEvent;
  overlay?: boolean;
  close?: () => void;
  open?: () => void;
  leaving?: boolean;
}) {
  const distanceLs = event.bodyDetails?.distanceLs;
  const knownDistance = Number.isFinite(distanceLs) ? distanceLs : undefined;
  if (overlay && event.scanSpecies)
    return (
      <section
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label={`Body ${event.scanSpecies.body}`}
        data-notification-id={event.id}
        data-category="exobiology"
        data-tone={notificationTone(event)}
        className={`unified-notice scan-species-notice ${leaving ? 'leaving' : ''}`}
      >
        <Dna className="unified-notice-icon" aria-hidden="true" />
        <div className="unified-notice-content">
          <h2>
            {notificationTone(event) === 'confirmed' ? 'Species identified' : 'Possible Exobiology'}
          </h2>
          <p className="notification-location">Body {event.scanSpecies.body}</p>
          <ul className={event.scanSpecies.species.length > 8 ? 'scan-species-columns' : undefined}>
            {(event.scanSpecies.species.length
              ? event.scanSpecies.species
              : ['Species unknown']
            ).map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <span className="notification-evidence">
            {event.scanSpecies.species.length ? notificationEvidence(event) : 'Signals only'}
          </span>
        </div>
      </section>
    );
  if (event.sampleCollection)
    return (
      <SampleCollectionCard
        sample={event.sampleCollection}
        event={event}
        overlay={overlay}
        close={close}
        open={open}
        leaving={leaving}
      />
    );
  return (
    <section
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={event.test ? 'Test notification' : event.title}
      data-notification-id={event.id}
      data-category={event.category}
      data-tone={notificationTone(event)}
      className={`unified-notice severity-${event.severity} ${leaving ? 'leaving' : ''}`}
    >
      {/* `noticeIcon` returns one of the imported icon components, never one made during render. */}
      {createElement(noticeIcon(event), {
        className: 'unified-notice-icon',
        'aria-hidden': 'true',
      })}
      <div className="unified-notice-content">
        <h2>{event.title}</h2>
        <p className="notification-location">{notificationLocation(event)}</p>
        <p>{notificationDescription(event)}</p>
        <MiningFindings event={event} compact={overlay} overlay={overlay} />
        <HgeTime event={event} />
        {event.bodyDetails?.type && <p>{event.bodyDetails.type}</p>}
        {knownDistance != null && <p>{knownDistance.toLocaleString()} Ls</p>}
        {event.bodyDetails?.terraformable && (
          <p>Terraformable{event.bodyDetails.landable ? ' · Landable' : ''}</p>
        )}
        <span className="notification-evidence">{notificationEvidence(event)}</span>
        {event.estimatedValue && (
          <p className="notification-value">
            Estimated base value {event.estimatedValue.credits.toLocaleString()} Cr{' '}
            <small>Bonuses excluded</small>
          </p>
        )}
        {!overlay && open && (
          <button onClick={open} className="notification-open">
            Open details <ArrowRight size={14} />
          </button>
        )}
      </div>
      {!overlay && close && (
        <button className="notification-close" aria-label="Dismiss popup" onClick={close}>
          <X size={18} />
        </button>
      )}
    </section>
  );
}
export function NotificationsHost({
  c,
  demo,
  watching,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
}) {
  const revision = useNotifications((s) => s.revision),
    ready = useNotifications((s) => s.ready),
    overlay = useNotifications((s) => s.overlay);
  const scope = systemScope(c, demo),
    key = notificationSystemKey(c),
    sent = useRef(''),
    probing = useRef(false),
    lastProbe = useRef(0),
    sounded = useRef(new Set<string>()),
    [visible, setVisible] = useState(document.visibilityState !== 'hidden'),
    [displayed, setDisplayed] = useState<NotificationCurrent | null>(null),
    [leaving, setLeaving] = useState(false),
    [detail, setDetail] = useState<NotificationEvent | null>(null);
  // Each change shows the current in-app notice, or lets the shown one leave (the effect below removes it).
  const [shownRevision, setShownRevision] = useState<number>();
  if (shownRevision !== revision) {
    setShownRevision(revision);
    const current = manager.current;
    if (current?.surfaces.app && !current.awaitingGame) {
      setDisplayed(current);
      setLeaving(false);
    } else setLeaving(true);
  }
  useLayoutEffect(() => {
    manager.setContext({
      scope,
      systemKey: key,
      watching: watching && c?.id === useApp.getState().snapshot?.state.active,
      replay: demo,
    });
    void loadNotifications(scope);
  }, [scope, key, demo, watching, c?.id]);
  useLayoutEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useLayoutEffect(() => {
    if (!desktop) return;
    let stop: (() => void) | undefined,
      dead = false;
    void listen<OverlayStatus>('notification-overlay-status', (e) => {
      if (!dead) useNotifications.setState({ overlay: e.payload });
    }).then((fn) => {
      if (dead) fn();
      else stop = fn;
    });
    void refreshOverlayStatus();
    return () => {
      dead = true;
      stop?.();
    };
  }, []);
  useLayoutEffect(() => {
    if (!ready) return;
    const advance = () => {
      const needsGame =
        desktop &&
        !manager.current &&
        manager.queue.length > 0 &&
        manager.settings.overlay.enabled &&
        ['game', 'both'].includes(manager.settings.location);
      if (needsGame) {
        if (probing.current) return;
        // Verify foreground at delivery time; a focus change can precede status delivery.
        if (Date.now() - lastProbe.current < 100) return;
        probing.current = true;
        lastProbe.current = Date.now();
        void readOverlayStatus()
          .then((fresh) => {
            useNotifications.setState({ overlay: fresh });
            manager.advance(Date.now(), visible, fresh.gameAvailable, true);
          })
          .catch((error) => {
            useNotifications.setState({ error: `Game overlay: ${String(error)}` });
            manager.advance(Date.now(), visible, false, true);
          })
          .finally(() => {
            probing.current = false;
          });
        return;
      }
      manager.advance(Date.now(), visible, overlay.gameAvailable, desktop);
    };
    advance();
    const timer = setInterval(advance, 100);
    const deadline = manager.current
      ? setTimeout(advance, Math.max(0, manager.current.until - Date.now()))
      : undefined;
    return () => {
      clearInterval(timer);
      clearTimeout(deadline);
    };
  }, [ready, visible, overlay.gameAvailable, revision]);
  useLayoutEffect(() => {
    const current = manager.current,
      id = current?.event.id ?? '',
      fingerprint = current
        ? JSON.stringify([current.event, !!current.awaitingGame, current.until])
        : '';
    if (desktop && sent.current !== fingerprint) {
      sent.current = fingerprint;
      void presentOnOverlay(
        current?.surfaces.game ? { ...current, settings: manager.settings.overlay } : null,
      )
        .then((ready) => {
          if (current?.awaitingGame) {
            if (ready) manager.activateGame(id);
            else manager.overlayFailed(id);
          }
        })
        .catch((e) => {
          manager.overlayFailed(id);
          useNotifications.setState({ error: `Game overlay: ${String(e)}` });
        });
    }
    if (current && !current.awaitingGame && manager.settings.sound && !sounded.current.has(id)) {
      sounded.current.add(id);
      const oldest = sounded.current.values().next();
      if (sounded.current.size > 1000 && !oldest.done) sounded.current.delete(oldest.value);
      if (desktop)
        void notificationBeep(id).catch((e) =>
          useNotifications.setState({ error: `Notification sound: ${String(e)}` }),
        );
    }
    if (current?.surfaces.app && !current.awaitingGame) return;
    // The card plays its leave animation, then goes.
    const t = setTimeout(() => setDisplayed(null), 250);
    return () => clearTimeout(t);
  }, [revision]);
  useLayoutEffect(
    () => () => {
      if (desktop) void presentOnOverlay(null).catch(() => {});
    },
    [],
  );
  if ((!displayed || !visible) && !detail) return null;
  return (
    <>
      {' '}
      {detail && <NotificationDetails event={detail} close={() => setDetail(null)} />}{' '}
      {displayed && visible && (
        <div className="unified-notice-layer" aria-label="Discovery notifications">
          <NotificationCard
            key={displayed.event.id}
            event={displayed.event}
            leaving={leaving}
            close={() => manager.finish()}
            open={() => {
              const event = displayed.event;
              manager.read(scope, event.id);
              manager.finish();
              void openNotification(event).then((opened) => {
                if (!opened) setDetail(event);
              });
            }}
          />
        </div>
      )}
    </>
  );
}
function NotificationDetails({ event, close }: { event: NotificationEvent; close: () => void }) {
  return (
    <StudioModal title="Discovery details" onClose={close}>
      <h3>{event.title}</h3>
      <p>{[event.system, event.body ?? event.site].filter(Boolean).join(' · ')}</p>
      <p>{event.description}</p>
      <MiningFindings event={event} />
      <p>
        {verificationLabel(event)} · {event.source}
      </p>
      <p>{new Date(event.timestamp).toLocaleString()}</p>
      {event.estimatedValue && (
        <p>Base estimate: {event.estimatedValue.credits.toLocaleString()} Cr. Bonuses excluded.</p>
      )}
      <p className="subtle">The source record is not available for direct navigation.</p>
    </StudioModal>
  );
}
// Routes use existing module workspaces; absent records open a truthful detail view.
export async function openNotification(event: NotificationEvent): Promise<boolean> {
  const d = event.destination;
  if (!d || event.scope !== manager.context.scope) return false;
  const app = useApp.getState(),
    c = app.snapshot?.state.commanders[app.selected || app.snapshot?.state.active || ''];
  if (d.module === 'HGE Finder' || d.module === 'Mining') {
    const page = d.module;
    useApp.setState((s) => ({
      discoveryRequest: {
        scope: event.scope,
        serial: (s.discoveryRequest?.serial ?? 0) + 1,
        page,
        system: d.system ?? event.system ?? '',
        material: d.material,
        confirmed: event.verification === 'journal',
      },
      ...(d.module === 'HGE Finder' ? { hgeMaterial: d.material } : {}),
    }));
    app.setPage(d.module);
    return true;
  }
  if (d.module === 'Explorer') {
    const body = [...explorerIndex(c, event.scope).bodies.values()]
      .flat()
      .find(
        (b) =>
          b.key === d.bodyKey ||
          (b.body === event.body && String(b.system_address) === event.systemKey),
      );
    if (!body) return false;
    await loadExplorerWorkspace(event.scope);
    useExplorerWorkspace.getState().update(event.scope, {
      view: 'System & Bodies',
      system: String(body.explorer_system_key ?? body.system_address),
      body: String(body.key ?? `${body.system_address}:${body.BodyID}`),
    });
    await saveExplorerWorkspace(event.scope);
    app.setPage('Explorer');
    return true;
  }
  if (d.module === 'Powerplay') {
    const row = Object.values(c?.powerplay?.systems ?? {}).find(
      (r) => r.name === event.system || r.id === event.systemKey,
    );
    if (!row) return false;
    await loadPowerWorkspace(event.scope);
    void updatePowerWorkspace(event.scope, { view: 'Systems', selected: row.id });
    app.setPage('Powerplay');
    return true;
  }
  return false;
}
const discoveryPanels = [
  {
    category: 'mining',
    name: 'Mining',
    page: 'Mining',
    action: 'Open Mining',
    noun: 'body',
    plural: 'bodies',
  },
  {
    category: 'hge',
    name: 'HGE',
    page: 'HGE Finder',
    action: 'Open HGE Finder',
    noun: 'notice',
    plural: 'notices',
  },
  {
    category: 'exobiology',
    name: 'Exobiology',
    page: 'Explorer',
    action: 'Open Explorer',
    noun: 'finding',
    plural: 'findings',
  },
] as const;

function DiscoveryEntry({
  record: r,
  scope,
  openDetails,
}: {
  record: NotificationRecord;
  scope: string;
  openDetails: (record: NotificationRecord) => void;
}) {
  return (
    <article
      data-category={r.category}
      data-tone={notificationTone(r)}
      className={`notification-history-row severity-${r.severity} ${r.read ? 'read' : ''}`}
    >
      {/* `noticeIcon` returns one of the imported icon components, never one made during render. */}
      {createElement(noticeIcon(r), {
        className: 'notification-history-icon',
        'aria-hidden': 'true',
      })}
      <button
        className="notification-history-open"
        onClick={() => {
          manager.read(scope, r.id);
          void openNotification(r).then((opened) => {
            if (!opened) openDetails(r);
          });
        }}
      >
        <strong>{r.title}</strong>
        {(r.body || r.site) && (
          <span className="notification-history-location">{r.body ?? r.site}</span>
        )}
        <span className={`notification-verification verification-${r.verification}`}>
          {notificationEvidence(r)}
        </span>
        <span className="notification-history-description">{notificationDescription(r)}</span>
        <MiningFindings event={r} />
        {r.estimatedValue && (
          <span className="notification-history-value">
            Estimated base: {r.estimatedValue.credits.toLocaleString()} Cr · Bonuses excluded
          </span>
        )}
        <small>{new Date(r.timestamp).toLocaleTimeString()}</small>
      </button>
      <div className="notification-history-actions">
        <button
          aria-label={`Mark ${r.title} as read`}
          disabled={r.read}
          onClick={() => manager.read(scope, r.id)}
        >
          <Check size={14} />
        </button>
        <button aria-label={`Dismiss ${r.title}`} onClick={() => manager.dismiss(scope, r.id)}>
          <X size={14} />
        </button>
      </div>
    </article>
  );
}

export function RecentDiscoveries({ c, demo }: { c?: Commander; demo: boolean }) {
  useNotifications((s) => s.revision);
  const scope = systemScope(c, demo),
    [detail, setDetail] = useState<NotificationRecord | null>(null);
  const visitId = manager.archives[scope]?.visit?.id;
  // A new scope or visit closes the open details.
  const visitKey = JSON.stringify([scope, visitId]);
  const [shownVisit, setShownVisit] = useState(visitKey);
  if (shownVisit !== visitKey) {
    setShownVisit(visitKey);
    setDetail(null);
  }
  const records = demo
    ? []
    : (manager.archives[scope]?.records ?? [])
        .filter(
          (r) =>
            !r.dismissed &&
            r.category !== 'powerplay' &&
            !(
              r.category === 'exobiology' &&
              ['Exploration route updated', 'Exploration destination reached'].includes(r.title)
            ) &&
            // Exobiology scans can arrive in bursts; show findings without waiting
            // for every three-second popup ahead of them to finish.
            (r.category === 'exobiology' || r.finishedAt) &&
            r.systemKey === notificationSystemKey(c) &&
            !!r.visitId &&
            r.visitId === manager.archives[scope]?.visit?.id &&
            manager.archives[scope]?.visit?.systemKey === notificationSystemKey(c),
        )
        .slice()
        .reverse();
  return (
    <DiscoveryWindow>
      <header>
        <h2>
          <Bell size={20} /> Current System Discoveries
        </h2>
        <small className="notification-current-system">
          {c?.system?.StarSystem ?? 'Current system'} · Current visit
        </small>
      </header>
      <div className="discovery-panels">
        {discoveryPanels.map((panel) => {
          const entries = records.filter(
              (r) =>
                r.category === panel.category &&
                (panel.category !== 'exobiology' || isExobiologyOpportunity(r)),
            ),
            Icon = icons[panel.category];
          return (
            <section
              key={`${scope}:${visitId}:${panel.category}`}
              className="discovery-panel"
              data-category={panel.category}
              aria-label={`${panel.name} discoveries`}
            >
              <header>
                <Icon className="discovery-panel-icon" size={27} aria-hidden="true" />
                <div className="discovery-panel-heading">
                  <h3>{panel.name}</h3>
                  <small>
                    {panel.category === 'exobiology'
                      ? entries.length
                        ? 'Potential in current system'
                        : 'Current visit'
                      : `${entries.length} ${entries.length === 1 ? panel.noun : panel.plural}`}
                  </small>
                </div>
                <button
                  className="discovery-panel-clear"
                  aria-label={`Clear ${panel.name} discoveries`}
                  title={`Clear ${panel.name} discoveries for this visit`}
                  disabled={!entries.length}
                  onClick={() => manager.clearVisit(scope, panel.category)}
                >
                  <X size={17} />
                </button>
              </header>
              <div
                className="notification-history current-system-history"
                role="region"
                aria-label={`${panel.name} discovery list`}
                tabIndex={0}
              >
                {panel.category === 'exobiology' && entries.length ? (
                  <article data-category="exobiology" className="discovery-exobiology-summary">
                    <Leaf size={30} aria-hidden="true" />
                    <strong>Possible exobiology in this system</strong>
                    <span>{c?.system?.StarSystem}</span>
                    <small>View findings in Explorer.</small>
                  </article>
                ) : entries.length ? (
                  entries.map((r) => (
                    <DiscoveryEntry key={r.id} record={r} scope={scope} openDetails={setDetail} />
                  ))
                ) : (
                  <p className="discovery-panel-empty">
                    {demo
                      ? 'Live discoveries appear when connected to your journals.'
                      : panel.category === 'exobiology'
                        ? 'No exobiology possibilities reported for this visit yet.'
                        : `No ${panel.name} findings recorded in this visit yet.`}
                  </p>
                )}
              </div>
              <footer>
                <button onClick={() => useApp.getState().setPage(panel.page)}>
                  {panel.action}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </footer>
            </section>
          );
        })}
      </div>
      {detail && <NotificationDetails event={detail} close={() => setDetail(null)} />}
    </DiscoveryWindow>
  );
}
export function NotificationSettingsPanel({
  section = 'all',
}: {
  section?: 'all' | 'delivery' | 'categories' | 'overlay';
} = {}) {
  useNotifications((s) => s.revision);
  const { ready, error, overlay } = useNotifications(),
    s = manager.settings,
    [message, setMessage] = useState('');
  useEffect(() => {
    void loadNotifications(manager.context.scope);
    void refreshOverlayStatus();
  }, []);
  const patch = (p: Partial<NotificationSettings>) => updateNotificationSettings(p),
    game = ['game', 'both'].includes(s.location);
  return (
    <section className="notification-settings" aria-label="Notifications">
      {(section === 'all' || section === 'delivery') && (
        <>
          {section === 'all' && <h3>Display Location</h3>}
          <label>
            Notification destination
            <select
              aria-label="Notification destination"
              disabled={!ready}
              value={s.location}
              onChange={(e) => {
                const location = e.target.value;
                if (!isOneOf(notificationLocations, location)) return;
                patch({
                  location,
                  overlay: { ...s.overlay, enabled: location === 'game' || location === 'both' },
                });
              }}
            >
              <option value="app">FrameShift Command only</option>
              <option disabled={!overlay.supported} value="game">
                Elite Dangerous game overlay only
              </option>
              <option disabled={!overlay.supported} value="both">
                Both application and game overlay
              </option>
              <option value="off">Popup notifications disabled</option>
            </select>
          </label>
          {!overlay.supported && (
            <p className="subtle">
              {overlay.error ?? 'Game overlay requires the Windows desktop application.'}
            </p>
          )}
          <label>
            Popup duration
            <select
              aria-label="Popup duration"
              value={s.duration}
              onChange={(e) => {
                const duration = Number(e.target.value);
                if (isOneOf(notificationDurations, duration)) patch({ duration });
              }}
            >
              {notificationDurations.map((v) => (
                <option key={v} value={v}>
                  {v} seconds
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.sound}
              disabled={!desktop}
              onChange={(e) => patch({ sound: e.target.checked })}
            />
            Play one notification sound
          </label>
          <p className="subtle">
            Popups off continues history collection. Disabling a category stops new events from that
            category. History belongs to the selected Commander; replay never produces live alerts.
          </p>
        </>
      )}
      {(section === 'all' || section === 'categories') && (
        <>
          <fieldset>
            <legend>Notification categories</legend>
            {notificationCategories.map((k) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={s.categories[k]}
                  onChange={(e) =>
                    patch({ categories: { ...s.categories, [k]: e.target.checked } })
                  }
                />
                {names[k]}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Sample collection</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={s.sampleCollections}
                onChange={(e) => patch({ sampleCollections: e.target.checked })}
              />
              Show sample collection cards
            </label>
            <p className="subtle">
              Shows the organism, sample progress, estimated base and conditional first-logged
              total. Uses the destination, duration and game-overlay position below. Exobiology and
              Explorer sample/analysis filters also apply.
            </p>
          </fieldset>
        </>
      )}
      {(section === 'all' || section === 'overlay') && game && (
        <fieldset>
          <legend>Game overlay</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={s.overlay.enabled}
              onChange={(e) => patch({ overlay: { ...s.overlay, enabled: e.target.checked } })}
            />
            Overlay enabled
          </label>
          <label>
            Monitor
            <select
              aria-label="Overlay monitor"
              value={s.overlay.monitor}
              onChange={(e) => patch({ overlay: { ...s.overlay, monitor: e.target.value } })}
            >
              <option value="auto">Automatic — game client</option>
              {overlay.displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Position
            <select
              aria-label="Overlay position"
              value={s.overlay.position}
              onChange={(e) => {
                const position = e.target.value;
                if (isOneOf(overlayPositions, position))
                  patch({ overlay: { ...s.overlay, position } });
              }}
            >
              {overlayPositions.map((p) => (
                <option key={p} value={p}>
                  {p.replaceAll('-', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label>
            Popup size
            <select
              aria-label="Overlay size"
              value={s.overlay.size}
              onChange={(e) => {
                const size = e.target.value;
                if (isOneOf(overlaySizes, size)) patch({ overlay: { ...s.overlay, size } });
              }}
            >
              {overlaySizes.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Opacity {Math.round(s.overlay.opacity * 100)}%
            <input
              aria-label="Overlay opacity"
              type="range"
              min="35"
              max="100"
              value={Math.round(s.overlay.opacity * 100)}
              onChange={(e) =>
                patch({ overlay: { ...s.overlay, opacity: Number(e.target.value) / 100 } })
              }
            />
          </label>
          <p>
            {overlay.gameDetected
              ? 'Elite Dangerous window detected.'
              : 'Waiting for Elite Dangerous.'}{' '}
            {overlay.gameAvailable
              ? 'Game is in the foreground.'
              : 'Overlay remains hidden until the game has focus.'}
          </p>
          {overlay.error && <p role="alert">{overlay.error}</p>}
          <p className="subtle">
            Manual monitor placement stays within the game client. Windowed and borderless modes
            require game acceptance. Exclusive fullscreen is unverified and may hide desktop
            overlays.
          </p>
          <button
            disabled={!s.overlay.enabled || !overlay.gameDetected}
            onClick={() => {
              setMessage('Test queued. Return to the game within 30 seconds.');
              void emitNotification({
                scope: manager.context.scope,
                category: 'exobiology',
                severity: 'info',
                title: 'Game overlay test',
                description:
                  'Test notification — no live discovery. Your game controls remain active.',
                source: 'Settings test',
                sourceId: 'test',
                verification: 'test',
                timestamp: new Date().toISOString(),
                dedupKey: `test:${Date.now()}`,
                test: true,
              });
            }}
          >
            Test overlay
          </button>
          <button
            disabled={!s.overlay.enabled || !overlay.gameDetected}
            onClick={() => {
              setMessage('Sample test queued. Return to the game within 30 seconds.');
              void emitNotification({
                scope: manager.context.scope,
                category: 'exobiology',
                severity: 'info',
                title: 'Genetic sample recorded',
                description: 'Synthetic sample test',
                source: 'Settings test',
                sourceId: 'sample-test',
                verification: 'test',
                timestamp: new Date().toISOString(),
                dedupKey: `sample-test:${Date.now()}`,
                test: true,
                sampleCollection: { name: 'Stratum Tectonicas', progress: 2, complete: false },
                estimatedValue: { credits: 19010800, basis: 'organic' },
              });
            }}
          >
            Test sample collection
          </button>
          {message && <p role="status">{message}</p>}
        </fieldset>
      )}
      {section === 'overlay' && !game && (
        <p className="subtle">
          Choose a destination that includes the game overlay under Popup Delivery to configure it.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function NotificationGameOverlay() {
  const [payload, setPayload] = useState<
      (NotificationCurrent & { settings: NotificationSettings['overlay'] }) | null
    >(null),
    [leaving, setLeaving] = useState(false);
  useLayoutEffect(() => {
    let dead = false,
      stop: (() => void) | undefined;
    void (async () => {
      const fn = await listen<typeof payload>('notification-overlay-presentation', (e) => {
        if (!dead) setPayload(e.payload);
      });
      if (dead) {
        fn();
        return;
      }
      stop = fn;
      await overlayReady(null);
    })();
    return () => {
      dead = true;
      stop?.();
    };
  }, []);
  // A new notice (or a new time for it) starts visible.
  const payloadKey = JSON.stringify([payload?.event.id, payload?.until, payload?.awaitingGame]);
  const [shownPayload, setShownPayload] = useState(payloadKey);
  if (shownPayload !== payloadKey) {
    setShownPayload(payloadKey);
    if (payload) setLeaving(false);
  }
  // Tells the backend the notice is showing and schedules its leave animation.
  const present = useEffectEvent(() => {
    if (!payload) return undefined;
    void overlayReady(payload.event.id);
    return setTimeout(() => setLeaving(true), Math.max(0, payload.until - Date.now() - 240));
  });
  useLayoutEffect(() => {
    const t = present();
    return () => clearTimeout(t);
  }, [payloadKey]);
  if (!payload) return null;
  return (
    <div
      className={`notification-game-surface ${payload.settings.size}`}
      style={{ opacity: payload.settings.opacity }}
    >
      <NotificationCard key={payload.event.id} event={payload.event} overlay leaving={leaving} />
    </div>
  );
}
