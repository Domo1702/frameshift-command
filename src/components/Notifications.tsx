import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from '../localization/use-display-format';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';
import { englishLocale, isLocale } from '../localization/locale-registry';
import { messageText, readLocalizedMessage } from '../localization/messages';
import { renderNotificationCopy } from '../lib/notification-copy';
import { formatters } from '../localization/formatters';
import { hasKey, isOneOf } from '../lib/closed-sets';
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
import { localizedErrorText } from '../lib/localized-text';

const names = {
  exobiology: 'Exobiology',
  mining: 'Mining',
  hge: 'HGE',
  powerplay: 'Powerplay',
  combat: 'Combat',
  navigation: 'Navigation',
};
const categoryKeys = {
  exobiology: 'events.categoryExobiology',
  mining: 'events.categoryMining',
  combat: 'events.categoryCombat',
  navigation: 'events.categoryNavigation',
} as const;
const icons = {
  exobiology: Dna,
  mining: Pickaxe,
  hge: Radar,
  powerplay: Orbit,
  combat: Swords,
  navigation: Compass,
};
const verification = {
  predicted: 'notificationDetails.verification.predicted',
  community: 'notificationDetails.verification.community',
  journal: 'notificationDetails.verification.journal',
  unknown: 'notificationDetails.verification.unknown',
  test: 'notificationDetails.verification.test',
} as const;
const verificationLabel = (event: NotificationEvent) =>
  event.miningFindings && new Set(event.miningFindings.map((f) => f.source)).size > 1
    ? 'notificationDetails.verification.mixed'
    : verification[event.verification];
type NotificationKey = import('i18next').ParseKeys<'notifications'>;
/** The English source names emitters store with each record; a source not listed here is shown as stored. */
const sourceLabels = {
  'Live journal': 'notificationDetails.source.liveJournal',
  Journal: 'notificationDetails.source.journal',
  'Faction conditions': 'notificationDetails.source.factionConditions',
  'Navigation guidance': 'notificationDetails.source.navigationGuidance',
  'Settings test': 'notificationDetails.source.settingsTest',
  'Live journal + Spansh community report': 'notificationDetails.source.journalAndSpansh',
  'Spansh community report': 'notificationDetails.source.spanshReport',
  'Canonn community sighting': 'notificationDetails.source.canonnSighting',
} as const satisfies Record<string, NotificationKey>;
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
  const { t: l10n } = useTranslation('notifications');
  const [now, setNow] = useState(() => Date.now());
  const expiry = event.hgeSignals?.expiresAt;
  useEffect(() => {
    if (expiry == null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiry]);
  return expiry != null && Number.isFinite(expiry) ? (
    <p className="notification-signal-time">
      {l10n('hgeTime.message.timeRemaining', { expiry: remainingSignalTime(expiry, now) })}
    </p>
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
  const { t: l10n } = useTranslation('notifications');
  const findings = event.miningFindings;
  const termLocale = useGameTermLocale();
  if (!findings?.length) return null;
  return (
    <span className="notification-mining-findings">
      {(compact ? findings.slice(0, 1) : findings).map((f) => (
        <span key={`${f.ring}:${f.material}`}>
          <strong>
            {miningGameLabel(termLocale, f.material)} ×{f.count}
          </strong>{' '}
          · {f.ring}
          <small>
            {f.pristine
              ? l10n('miningFindings.text.pristineReserves')
              : l10n('miningFindings.text.reserveGradeUnknown')}
            {!overlay &&
              ` · ${l10n(f.source === 'journal' ? verification.journal : verification.community)}`}
          </small>
        </span>
      ))}
      {compact && findings.length > 1 && (
        <span>
          {l10n('miningFindings.message.moreResourcesDashboard', { count: findings.length - 1 })}
        </span>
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
  const { t: l10n } = useTranslation('notifications');
  const base = event.estimatedValue?.basis === 'organic' ? event.estimatedValue.credits : undefined;
  const termLocale = useGameTermLocale();
  const { title } = useNoticeCopy(event);
  const value = (n?: number) => formatters(termLocale).credits(n);
  return (
    <section
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={event.test ? l10n('sampleCollectionCard.accessible.testSampleCollection') : title}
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
              ? l10n('sampleCollectionCard.text.testSampleCollection')
              : sample.complete
                ? l10n('sampleCollectionCard.text.analysisComplete')
                : l10n('sampleCollectionCard.text.sampleCollected')}
          </small>
          <strong className="collection-progress">{sample.progress ?? '?'} / 3</strong>
        </div>
        <p
          className="collection-location"
          title={[event.system, event.body].filter(Boolean).join(' · ')}
        >
          {notificationLocation(event) || l10n('sampleCollectionCard.text.bodyNotRecorded')}
        </p>
        <div className="collection-values">
          <div>
            <small>{l10n('sampleCollectionCard.text.estimatedBase')}</small>
            <strong>{value(base)}</strong>
          </div>
          <div>
            <small>{l10n('sampleCollectionCard.text.firstLoggedBonus')}</small>
            <strong>{value(base == null ? undefined : base * 5)}</strong>
          </div>
        </div>
        {Number.isFinite(sample.separationMetres) && (
          <p className="collection-separation">
            {l10n('sampleCollectionCard.message.sampleSeparation', {
              separationMetres: sample.separationMetres,
            })}
          </p>
        )}
        <p className="collection-caveat">
          {l10n('sampleCollectionCard.text.conditionalTotalEligibility')}
        </p>
        {!overlay && open && (
          <button onClick={open} className="notification-open">
            {l10n('sampleCollectionCard.action.openDetails')}
            <ArrowRight size={12} />
          </button>
        )}
      </div>
      {!overlay && close && (
        <button
          className="notification-close"
          aria-label={l10n('sampleCollectionCard.accessible.dismissPopup')}
          onClick={close}
        >
          <X size={16} />
        </button>
      )}
    </section>
  );
}
function useNoticeCopy(event: NotificationEvent) {
  const { i18n } = useTranslation('notifications');
  const locale = isLocale(i18n.language) ? i18n.language : englishLocale;
  const message = readLocalizedMessage(event.localizedDetail);
  const structured =
    locale === englishLocale
      ? undefined
      : renderNotificationCopy(event.localizedCopy, i18n, locale);
  const detail =
    message?.messageKey === 'notifications:operations.hullAt'
      ? messageText(i18n, locale, message)
      : undefined;
  return {
    title: structured?.title ?? event.title,
    detail: structured?.detail ?? detail,
  };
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
  const { t: l10n } = useTranslation('notifications');
  const { title, detail } = useNoticeCopy(event);
  const termLocale = useGameTermLocale();
  const distanceLs = event.bodyDetails?.distanceLs;
  const knownDistance = Number.isFinite(distanceLs) ? distanceLs : undefined;
  if (overlay && event.scanSpecies)
    return (
      <section
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label={l10n('notificationCard.accessible.body', { body: event.scanSpecies.body })}
        data-notification-id={event.id}
        data-category="exobiology"
        data-tone={notificationTone(event)}
        className={`unified-notice scan-species-notice ${leaving ? 'leaving' : ''}`}
      >
        <Dna className="unified-notice-icon" aria-hidden="true" />
        <div className="unified-notice-content">
          <h2>
            {notificationTone(event) === 'confirmed'
              ? l10n('notificationCard.heading.speciesIdentified')
              : l10n('notificationCard.heading.possibleExobiology')}
          </h2>
          <p className="notification-location">
            {l10n('notificationCard.message.body', { body: event.scanSpecies.body })}
          </p>
          <ul className={event.scanSpecies.species.length > 8 ? 'scan-species-columns' : undefined}>
            {event.scanSpecies.species.length ? (
              event.scanSpecies.species.map((name) => (
                <li key={name}>{gameLabel(termLocale, 'species', name, name)}</li>
              ))
            ) : (
              <li>{l10n('notificationCard.text.speciesUnknown')}</li>
            )}
          </ul>
          <span className="notification-evidence">
            {event.scanSpecies.species.length
              ? notificationEvidence(event, (key) => l10n(`evidence.${key}`))
              : l10n('notificationCard.text.signalsOnly')}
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
      aria-label={event.test ? l10n('notificationCard.accessible.testNotification') : title}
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
        <h2>{title}</h2>
        <p className="notification-location">{notificationLocation(event)}</p>
        <p>{detail ?? notificationDescription(event)}</p>
        <MiningFindings event={event} compact={overlay} overlay={overlay} />
        <HgeTime event={event} />
        {event.bodyDetails?.type && (
          <p>
            {gameLabel(termLocale, 'planetClass', event.bodyDetails.type, event.bodyDetails.type)}
          </p>
        )}
        {knownDistance != null && <p>{formatters(termLocale).decimal(knownDistance)} Ls</p>}
        {event.bodyDetails?.terraformable && (
          <p>
            {l10n('notificationCard.text.terraformable')}
            {event.bodyDetails.landable ? l10n('notificationCard.text.landable') : ''}
          </p>
        )}
        <span className="notification-evidence">
          {notificationEvidence(event, (key) => l10n(`evidence.${key}`))}
        </span>
        {event.estimatedValue && (
          <p className="notification-value">
            {l10n('notificationCard.text.estimatedBaseValue')}
            {formatters(termLocale).integer(event.estimatedValue.credits)} Cr{' '}
            <small>{l10n('notificationCard.text.bonusesExcluded')}</small>
          </p>
        )}
        {!overlay && open && (
          <button onClick={open} className="notification-open">
            {l10n('notificationCard.action.openDetails')}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
      {!overlay && close && (
        <button
          className="notification-close"
          aria-label={l10n('notificationCard.accessible.dismissPopup')}
          onClick={close}
        >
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
  const { t: l10n, i18n } = useTranslation('notifications');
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
  const reportOverlayError = useEffectEvent((e: unknown) =>
    useNotifications.setState({
      error: l10n('notificationsHost.message.overlayError', { error: localizedErrorText(i18n, e) }),
    }),
  );
  const reportSoundError = useEffectEvent((e: unknown) =>
    useNotifications.setState({
      error: l10n('notificationsHost.message.soundError', { error: localizedErrorText(i18n, e) }),
    }),
  );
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
            reportOverlayError(error);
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
          reportOverlayError(e);
        });
    }
    if (current && !current.awaitingGame && manager.settings.sound && !sounded.current.has(id)) {
      sounded.current.add(id);
      const oldest = sounded.current.values().next();
      if (sounded.current.size > 1000 && !oldest.done) sounded.current.delete(oldest.value);
      if (desktop) void notificationBeep(id).catch((e) => reportSoundError(e));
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
        <div
          className="unified-notice-layer"
          aria-label={l10n('notificationsHost.accessible.discoveryNotifications')}
        >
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
  const { t: l10n } = useTranslation('notifications');
  const format = useDisplayFormat();
  const sourceLabel = (source: string) =>
    hasKey(sourceLabels, source) ? l10n(sourceLabels[source]) : source;
  const { title, detail } = useNoticeCopy(event);
  return (
    <StudioModal title={l10n('notificationDetails.title.discoveryDetails')} onClose={close}>
      <h3>{title}</h3>
      <p>{[event.system, event.body ?? event.site].filter(Boolean).join(' · ')}</p>
      <p>{detail ?? event.description}</p>
      <MiningFindings event={event} />
      <p>
        {l10n(verificationLabel(event))} · {sourceLabel(event.source)}
      </p>
      <p>{format.timestamp(event.timestamp)}</p>
      {event.estimatedValue && (
        <p>
          {l10n('notificationDetails.message.baseEstimate', {
            value: format.decimal(event.estimatedValue.credits),
          })}
        </p>
      )}
      <p className="subtle">{l10n('notificationDetails.text.sourceRecordNot')}</p>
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
    name: 'events.categoryMining',
    page: 'Mining',
    pageName: 'navigation:pages.mining',
  },
  {
    category: 'hge',
    // An abbreviation every language keeps.
    name: null,
    page: 'HGE Finder',
    pageName: 'navigation:pages.hgeFinder',
  },
  {
    category: 'exobiology',
    name: 'events.categoryExobiology',
    page: 'Explorer',
    pageName: 'navigation:pages.explorer',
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
  const { t: l10n } = useTranslation('notifications');
  const format = useDisplayFormat();
  const { title, detail } = useNoticeCopy(r);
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
        <strong>{title}</strong>
        {(r.body || r.site) && (
          <span className="notification-history-location">{r.body ?? r.site}</span>
        )}
        <span className={`notification-verification verification-${r.verification}`}>
          {notificationEvidence(r, (key) => l10n(`evidence.${key}`))}
        </span>
        <span className="notification-history-description">{detail ?? r.description}</span>
        <MiningFindings event={r} />
        {r.estimatedValue && (
          <span className="notification-history-value">
            {l10n('discoveryEntry.message.estimatedBase', {
              value: format.decimal(r.estimatedValue.credits),
            })}
          </span>
        )}
        <small>{format.timeOfDay(r.timestamp)}</small>
      </button>
      <div className="notification-history-actions">
        <button
          aria-label={l10n('discoveryEntry.accessible.markAsRead', { title })}
          disabled={r.read}
          onClick={() => manager.read(scope, r.id)}
        >
          <Check size={14} />
        </button>
        <button
          aria-label={l10n('discoveryEntry.accessible.dismiss', { title })}
          onClick={() => manager.dismiss(scope, r.id)}
        >
          <X size={14} />
        </button>
      </div>
    </article>
  );
}

export function RecentDiscoveries({ c, demo }: { c?: Commander; demo: boolean }) {
  const { t: l10n } = useTranslation(['notifications', 'navigation']);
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
          <Bell size={20} />
          {l10n('recentDiscoveries.heading.currentSystemDiscoveries')}
        </h2>
        <small className="notification-current-system">
          {c?.system?.StarSystem ?? l10n('recentDiscoveries.text.currentSystem')}
          {l10n('recentDiscoveries.text.currentVisit')}
        </small>
      </header>
      <div className="discovery-panels">
        {discoveryPanels.map((item) => {
          const panel = { ...item, name: item.name ? l10n(item.name) : 'HGE' };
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
              aria-label={l10n('recentDiscoveries.accessible.discoveries', { name: panel.name })}
            >
              <header>
                <Icon className="discovery-panel-icon" size={27} aria-hidden="true" />
                <div className="discovery-panel-heading">
                  <h3>{panel.name}</h3>
                  <small>
                    {panel.category === 'exobiology'
                      ? entries.length
                        ? l10n('recentDiscoveries.text.potentialCurrentSystem')
                        : l10n('recentDiscoveries.text.emptyCurrentVisit')
                      : l10n(`counts.${panel.category}`, { count: entries.length })}
                  </small>
                </div>
                <button
                  className="discovery-panel-clear"
                  aria-label={l10n('recentDiscoveries.accessible.clearDiscoveries', {
                    name: panel.name,
                  })}
                  title={l10n('recentDiscoveries.title.clearDiscoveriesFor', { name: panel.name })}
                  disabled={!entries.length}
                  onClick={() => manager.clearVisit(scope, panel.category)}
                >
                  <X size={17} />
                </button>
              </header>
              <div
                className="notification-history current-system-history"
                role="region"
                aria-label={l10n('recentDiscoveries.accessible.discoveryList', {
                  name: panel.name,
                })}
                tabIndex={0}
              >
                {panel.category === 'exobiology' && entries.length ? (
                  <article data-category="exobiology" className="discovery-exobiology-summary">
                    <Leaf size={30} aria-hidden="true" />
                    <strong>{l10n('recentDiscoveries.text.possibleExobiologySystem')}</strong>
                    <span>{c?.system?.StarSystem}</span>
                    <small>{l10n('recentDiscoveries.text.viewFindingsExplorer')}</small>
                  </article>
                ) : entries.length ? (
                  entries.map((r) => (
                    <DiscoveryEntry key={r.id} record={r} scope={scope} openDetails={setDetail} />
                  ))
                ) : (
                  <p className="discovery-panel-empty">
                    {demo
                      ? l10n('recentDiscoveries.text.liveDiscoveriesAppear')
                      : panel.category === 'exobiology'
                        ? l10n('recentDiscoveries.text.noExobiologyPossibilities')
                        : l10n('recentDiscoveries.text.noFindingsRecorded', { name: panel.name })}
                  </p>
                )}
              </div>
              <footer>
                <button onClick={() => useApp.getState().setPage(panel.page)}>
                  {l10n('recentDiscoveries.action.openPage', { page: l10n(panel.pageName) })}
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
  const { t: l10n } = useTranslation('notifications');
  useNotifications((s) => s.revision);
  const { ready, error, overlay } = useNotifications(),
    s = manager.settings,
    [message, setMessage] = useState<'events.testQueued' | 'events.sampleQueued'>();
  useEffect(() => {
    void loadNotifications(manager.context.scope);
    void refreshOverlayStatus();
  }, []);
  const patch = (p: Partial<NotificationSettings>) => updateNotificationSettings(p),
    game = ['game', 'both'].includes(s.location);
  return (
    <section
      className="notification-settings"
      aria-label={l10n('notificationSettingsPanel.accessible.notifications')}
    >
      {(section === 'all' || section === 'delivery') && (
        <>
          {section === 'all' && (
            <h3>{l10n('notificationSettingsPanel.heading.displayLocation')}</h3>
          )}
          <label>
            {l10n('notificationSettingsPanel.text.notificationDestination')}
            <select
              aria-label={l10n('notificationSettingsPanel.accessible.notificationDestination')}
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
              <option value="app">
                {l10n('notificationSettingsPanel.option.frameshiftCommandOnly')}
              </option>
              <option disabled={!overlay.supported} value="game">
                {l10n('notificationSettingsPanel.option.eliteDangerousGame')}
              </option>
              <option disabled={!overlay.supported} value="both">
                {l10n('notificationSettingsPanel.option.bothApplicationGame')}
              </option>
              <option value="off">
                {l10n('notificationSettingsPanel.option.popupNotificationsDisabled')}
              </option>
            </select>
          </label>
          {!overlay.supported && (
            <p className="subtle">
              {overlay.error ?? l10n('notificationSettingsPanel.text.gameOverlayRequires')}
            </p>
          )}
          <label>
            {l10n('notificationSettingsPanel.text.popupDuration')}
            <select
              aria-label={l10n('notificationSettingsPanel.accessible.popupDuration')}
              value={s.duration}
              onChange={(e) => {
                const duration = Number(e.target.value);
                if (isOneOf(notificationDurations, duration)) patch({ duration });
              }}
            >
              {notificationDurations.map((v) => (
                <option key={v} value={v}>
                  {l10n('notificationSettingsPanel.message.seconds', { v })}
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
            {l10n('notificationSettingsPanel.text.playOneNotification')}
          </label>
          <p className="subtle">{l10n('notificationSettingsPanel.text.popupsOffContinues')}</p>
        </>
      )}
      {(section === 'all' || section === 'categories') && (
        <>
          <fieldset>
            <legend>{l10n('notificationSettingsPanel.text.notificationCategories')}</legend>
            {notificationCategories.map((k) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={s.categories[k]}
                  onChange={(e) =>
                    patch({ categories: { ...s.categories, [k]: e.target.checked } })
                  }
                />
                {k === 'hge' || k === 'powerplay' ? names[k] : l10n(categoryKeys[k])}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>{l10n('notificationSettingsPanel.text.sampleCollection')}</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={s.sampleCollections}
                onChange={(e) => patch({ sampleCollections: e.target.checked })}
              />
              {l10n('notificationSettingsPanel.text.showSampleCollection')}
            </label>
            <p className="subtle">{l10n('notificationSettingsPanel.text.showsOrganismSample')}</p>
          </fieldset>
        </>
      )}
      {(section === 'all' || section === 'overlay') && game && (
        <fieldset>
          <legend>{l10n('notificationSettingsPanel.text.gameOverlay')}</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={s.overlay.enabled}
              onChange={(e) => patch({ overlay: { ...s.overlay, enabled: e.target.checked } })}
            />
            {l10n('notificationSettingsPanel.text.overlayEnabled')}
          </label>
          <label>
            {l10n('notificationSettingsPanel.text.monitor')}
            <select
              aria-label={l10n('notificationSettingsPanel.accessible.overlayMonitor')}
              value={s.overlay.monitor}
              onChange={(e) => patch({ overlay: { ...s.overlay, monitor: e.target.value } })}
            >
              <option value="auto">
                {l10n('notificationSettingsPanel.option.automaticGameClient')}
              </option>
              {overlay.displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('notificationSettingsPanel.text.position')}
            <select
              aria-label={l10n('notificationSettingsPanel.accessible.overlayPosition')}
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
            {l10n('notificationSettingsPanel.text.popupSize')}
            <select
              aria-label={l10n('notificationSettingsPanel.accessible.overlaySize')}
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
            {l10n('notificationSettingsPanel.text.opacity')}
            {Math.round(s.overlay.opacity * 100)}%
            <input
              aria-label={l10n('notificationSettingsPanel.accessible.overlayOpacity')}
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
              ? l10n('notificationSettingsPanel.text.eliteDangerousWindow')
              : l10n('notificationSettingsPanel.text.waitingForElite')}{' '}
            {overlay.gameAvailable
              ? l10n('notificationSettingsPanel.text.gameForeground')
              : l10n('notificationSettingsPanel.text.overlayRemainsHidden')}
          </p>
          {overlay.error && <p role="alert">{overlay.error}</p>}
          <p className="subtle">{l10n('notificationSettingsPanel.text.manualMonitorPlacement')}</p>
          <button
            disabled={!s.overlay.enabled || !overlay.gameDetected}
            onClick={() => {
              setMessage('events.testQueued');
              void emitNotification({
                scope: manager.context.scope,
                category: 'exobiology',
                severity: 'info',
                title: 'Game overlay test',
                localizedCopy: { title: 'events.testTitle', detail: { key: 'events.testDetail' } },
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
            {l10n('notificationSettingsPanel.action.testOverlay')}
          </button>
          <button
            disabled={!s.overlay.enabled || !overlay.gameDetected}
            onClick={() => {
              setMessage('events.sampleQueued');
              void emitNotification({
                scope: manager.context.scope,
                category: 'exobiology',
                severity: 'info',
                title: 'Genetic sample recorded',
                localizedCopy: { title: 'events.sample', detail: { key: 'events.testSample' } },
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
            {l10n('notificationSettingsPanel.action.testSampleCollection')}
          </button>
          {message && <p role="status">{l10n(message)}</p>}
        </fieldset>
      )}
      {section === 'overlay' && !game && (
        <p className="subtle">{l10n('notificationSettingsPanel.text.chooseDestinationIncludes')}</p>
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
