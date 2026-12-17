import { fromKeys, isOneOf } from './closed-sets';
import type { LocalizedMessage } from './generated/LocalizedMessage';
import type { NotificationCopy } from './notification-copy';
export const notificationCategories = [
  'exobiology',
  'mining',
  'hge',
  'powerplay',
  'combat',
  'navigation',
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export type Verification = 'predicted' | 'community' | 'journal' | 'test' | 'unknown';
export type NotificationSeverity = 'potential' | 'high' | 'info';
export type NotificationDestination = {
  module: 'Explorer' | 'Mining' | 'HGE Finder' | 'Powerplay' | 'Combat Operations' | 'Navigation';
  system?: string;
  systemKey?: string;
  bodyKey?: string;
  material?: string;
  recordId?: string;
};
export type NotificationEvent = {
  navigation?: { kind: string; speech: boolean };
  delivery?: { app: boolean; game: boolean };
  operation?: { kind: string; name?: string; value?: number; speech: boolean };
  localizedDetail?: LocalizedMessage | undefined;
  localizedCopy?: NotificationCopy;
  id: string;
  groupKey?: string;
  miningFindings?: MiningNotificationFinding[];
  visitId?: string;
  scope: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  description: string;
  system?: string;
  systemKey?: string;
  body?: string;
  bodyKey?: string;
  site?: string;
  source: string;
  sourceId: string;
  verification: Verification;
  timestamp: string;
  dedupKey: string;
  destination?: NotificationDestination;
  expiresAt?: number;
  estimatedValue?: { credits: number; basis: 'organic' | 'cartographic' };
  sampleCollection?: {
    name: string;
    progress: number | null;
    complete: boolean;
    separationMetres?: number;
  };
  scanSpecies?: { body: string; species: string[]; identified?: string[] };
  bodyDetails?: { type?: string; distanceLs?: number; landable?: boolean; terraformable?: boolean };
  hgeSignals?: { active: number; expiresAt?: number };
  test?: boolean;
  relevance?: 'system' | 'commander';
};
export type MiningNotificationFinding = {
  ring: string;
  material: string;
  count: number;
  pristine: boolean;
  source: 'journal' | 'community';
};
export type NotificationInput = Omit<NotificationEvent, 'id'> & { id?: string };
export type NotificationRecord = NotificationEvent & {
  read: boolean;
  dismissed: boolean;
  receivedAt: number;
  finishedAt?: number;
  reason?: string;
};
export const notificationLocations = ['app', 'game', 'both', 'off'] as const;
export const notificationDurations = [3, 5, 10] as const;
export const overlayPositions = [
  'centre',
  'top-centre',
  'bottom-centre',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const;
export const overlaySizes = ['compact', 'normal', 'large'] as const;
export type NotificationSettings = {
  version: 1;
  location: (typeof notificationLocations)[number];
  duration: (typeof notificationDurations)[number];
  categories: Record<Exclude<NotificationCategory, 'navigation'>, boolean> & {
    navigation?: boolean;
  };
  sound: boolean;
  sampleCollections: boolean;
  overlay: {
    enabled: boolean;
    monitor: string;
    position: (typeof overlayPositions)[number];
    size: (typeof overlaySizes)[number];
    opacity: number;
  };
};
export const defaultNotificationSettings = (): NotificationSettings => ({
  version: 1,
  location: 'app',
  duration: 3,
  categories: {
    exobiology: true,
    mining: true,
    hge: true,
    powerplay: true,
    combat: true,
    navigation: true,
  },
  sound: false,
  sampleCollections: true,
  overlay: { enabled: false, monitor: 'auto', position: 'centre', size: 'normal', opacity: 0.95 },
});
export function normalizeNotificationSettings(
  raw?: Partial<NotificationSettings> | null,
): NotificationSettings {
  const d = defaultNotificationSettings(),
    r = raw ?? {};
  return {
    version: 1,
    location: isOneOf(notificationLocations, r.location) ? r.location : d.location,
    duration:
      Number(r.duration) === 8 ? 10 : isOneOf(notificationDurations, r.duration) ? r.duration : 3,
    sound: r.sound === true,
    sampleCollections: r.sampleCollections !== false,
    categories: fromKeys(notificationCategories, (c) =>
      typeof r.categories?.[c] === 'boolean' ? r.categories[c] : true,
    ),
    overlay: {
      enabled: r.overlay?.enabled === true,
      monitor:
        typeof r.overlay?.monitor === 'string' && r.overlay.monitor.length < 200
          ? r.overlay.monitor
          : 'auto',
      position: isOneOf(overlayPositions, r.overlay?.position) ? r.overlay.position : 'centre',
      size: isOneOf(overlaySizes, r.overlay?.size) ? r.overlay.size : 'normal',
      opacity:
        typeof r.overlay?.opacity === 'number' && Number.isFinite(r.overlay.opacity)
          ? Math.max(0.35, Math.min(1, r.overlay.opacity))
          : 0.95,
    },
  };
}
export type NotificationArchive = {
  version: 1;
  records: NotificationRecord[];
  seen: string[];
  visit?: { systemKey: string; id: string };
};
type Pending = { event: NotificationEvent; queuedAt: number; sequence: number };
export type NotificationCurrent = {
  awaitingGame?: boolean;
  event: NotificationEvent;
  startedAt: number;
  until: number;
  surfaces: { app: boolean; game: boolean };
};
export class NotificationManager {
  settings = defaultNotificationSettings();
  archives: Record<string, NotificationArchive> = {};
  queue: Pending[] = [];
  current: NotificationCurrent | null = null;
  context = { scope: '', systemKey: '', watching: false, replay: false };
  sequence = 0;
  urgentStreak = 0;
  revision = 0;
  constructor(
    public changed: () => void = () => {},
    public accepted: (event: NotificationRecord) => void = () => {},
  ) {}
  private change() {
    this.revision++;
    this.changed();
  }
  restore(scope: string, raw: Partial<NotificationArchive> | null, now = Date.now()) {
    const records = Array.isArray(raw?.records)
      ? raw.records
          .filter(
            (r) =>
              r &&
              typeof r === 'object' &&
              r.scope === scope &&
              this.valid(r) &&
              typeof r.id === 'string',
          )
          .slice(-250)
          .map((r) => ({
            ...r,
            read: r.read === true,
            dismissed: r.dismissed === true,
            receivedAt: Number.isFinite(r.receivedAt) ? r.receivedAt : Date.parse(r.timestamp),
            finishedAt: Number.isFinite(r.finishedAt) ? r.finishedAt : now,
            reason: r.reason ?? 'Restored history; not replayed',
          }))
      : [];
    this.archives[scope] = {
      version: 1,
      records,
      visit:
        typeof raw?.visit?.id === 'string' &&
        raw.visit.id.length <= 200 &&
        typeof raw.visit.systemKey === 'string' &&
        raw.visit.systemKey.length <= 200
          ? raw.visit
          : undefined,
      seen: Array.isArray(raw?.seen)
        ? raw.seen.filter((s) => typeof s === 'string' && s.length < 1600).slice(-2000)
        : records.map((r) => this.key(r)),
    };
    this.ensureVisit();
    this.change();
  }
  private ensureVisit() {
    const archive = this.archives[this.context.scope];
    if (archive && this.context.systemKey && archive.visit?.systemKey !== this.context.systemKey)
      archive.visit = { systemKey: this.context.systemKey, id: globalThis.crypto.randomUUID() };
  }
  setContext(context: typeof this.context, now = Date.now()) {
    const changed =
      context.scope !== this.context.scope ||
      context.systemKey !== this.context.systemKey ||
      context.replay !== this.context.replay ||
      !context.watching;
    this.context = context;
    this.ensureVisit();
    if (changed) {
      if (this.current && !this.relevant(this.current.event))
        this.finish(now, 'Location/profile changed');
      const kept: Pending[] = [];
      for (const p of this.queue) {
        if (this.relevant(p.event)) kept.push(p);
        else this.historyFinish(p.event, now, 'Location/profile changed');
      }
      this.queue = kept;
      this.change();
    }
  }
  setSettings(raw: NotificationSettings, now = Date.now()) {
    this.settings = normalizeNotificationSettings(raw);
    // A display-mode change ends the current presentation; it must not replay on a new surface.
    if (this.current) this.finish(now, 'Notification preferences changed');
    this.queue = this.queue.filter((p) => {
      if (
        this.settings.location === 'off' ||
        !this.settings.categories[p.event.category] ||
        (p.event.sampleCollection && !this.settings.sampleCollections)
      ) {
        this.historyFinish(p.event, now, 'Popup/category disabled');
        return false;
      }
      return true;
    });
    this.change();
  }
  private key(e: NotificationEvent | NotificationInput) {
    return JSON.stringify([
      e.category,
      e.scope,
      e.systemKey ?? e.system ?? '',
      e.bodyKey ?? e.body ?? e.site ?? '',
      e.verification,
      e.dedupKey,
    ]);
  }
  private valid(e: NotificationInput) {
    return (
      notificationCategories.includes(e.category) &&
      ['potential', 'high', 'info'].includes(e.severity) &&
      ['predicted', 'community', 'journal', 'test', 'unknown'].includes(e.verification) &&
      typeof e.title === 'string' &&
      e.title.length > 0 &&
      e.title.length <= 180 &&
      typeof e.description === 'string' &&
      e.description.length <= 1600 &&
      typeof e.dedupKey === 'string' &&
      e.dedupKey.length <= 800 &&
      Number.isFinite(Date.parse(e.timestamp)) &&
      typeof e.scope === 'string' &&
      e.scope.length <= 200 &&
      typeof e.source === 'string' &&
      e.source.length <= 160 &&
      typeof e.sourceId === 'string' &&
      e.sourceId.length <= 900 &&
      (!e.delivery ||
        (typeof e.delivery.app === 'boolean' && typeof e.delivery.game === 'boolean')) &&
      (!e.navigation ||
        (e.category === 'navigation' &&
          [
            'calculated',
            'waypoint',
            'boost',
            'refuel',
            'fsd',
            'scheduled',
            'approaching',
            'arrival',
            'fuel',
            'completed',
            'deviated',
          ].includes(e.navigation.kind) &&
          typeof e.navigation.speech === 'boolean')) &&
      (!e.operation ||
        (['mining', 'combat'].includes(e.category) &&
          e.verification === 'journal' &&
          [
            'core',
            'composition',
            'cargo',
            'pristine',
            'heat-mining',
            'attack',
            'shield-down',
            'shield-up',
            'hull',
            'heat',
            'bounty',
            'bond',
          ].includes(e.operation.kind) &&
          typeof e.operation.speech === 'boolean' &&
          (e.operation.name == null ||
            (typeof e.operation.name === 'string' && e.operation.name.length <= 180)) &&
          (e.operation.value == null ||
            (Number.isSafeInteger(e.operation.value) && e.operation.value >= 0)))) &&
      (e.groupKey == null ||
        (e.category === 'mining' &&
          typeof e.groupKey === 'string' &&
          e.groupKey.length > 0 &&
          e.groupKey.length <= 300 &&
          !!e.bodyKey &&
          !!e.systemKey)) &&
      (e.miningFindings == null ||
        (e.category === 'mining' &&
          Array.isArray(e.miningFindings) &&
          e.miningFindings.length <= 128 &&
          e.miningFindings.every(
            (f) =>
              f &&
              typeof f.ring === 'string' &&
              f.ring.length <= 200 &&
              typeof f.material === 'string' &&
              f.material.length <= 100 &&
              Number.isInteger(f.count) &&
              f.count > 0 &&
              typeof f.pristine === 'boolean' &&
              ['journal', 'community'].includes(f.source),
          ))) &&
      (!e.scanSpecies ||
        (e.category === 'exobiology' &&
          !e.sampleCollection &&
          typeof e.scanSpecies.body === 'string' &&
          e.scanSpecies.body.length > 0 &&
          e.scanSpecies.body.length <= 200 &&
          Array.isArray(e.scanSpecies.species) &&
          e.scanSpecies.species.length <= 128 &&
          e.scanSpecies.species.every(
            (s) => typeof s === 'string' && s.length > 0 && s.length <= 180,
          ) &&
          (e.scanSpecies.identified == null ||
            (Array.isArray(e.scanSpecies.identified) &&
              e.scanSpecies.identified.length <= 128 &&
              e.scanSpecies.identified.every(
                (s) => typeof s === 'string' && (e.scanSpecies?.species ?? []).includes(s),
              ))))) &&
      (!e.sampleCollection ||
        (e.category === 'exobiology' &&
          ['journal', 'test'].includes(e.verification) &&
          typeof e.sampleCollection.name === 'string' &&
          e.sampleCollection.name.length > 0 &&
          e.sampleCollection.name.length <= 180 &&
          typeof e.sampleCollection.complete === 'boolean' &&
          (e.sampleCollection.separationMetres == null ||
            (Number.isFinite(e.sampleCollection.separationMetres) &&
              e.sampleCollection.separationMetres > 0 &&
              e.sampleCollection.separationMetres <= 10000)) &&
          (e.sampleCollection.progress === null ||
            (Number.isInteger(e.sampleCollection.progress) &&
              e.sampleCollection.progress >= 1 &&
              e.sampleCollection.progress <= 3)) &&
          (!e.sampleCollection.complete || e.sampleCollection.progress === 3))) &&
      (!e.bodyDetails ||
        ((e.bodyDetails.type == null ||
          (typeof e.bodyDetails.type === 'string' && e.bodyDetails.type.length <= 200)) &&
          (e.bodyDetails.distanceLs == null ||
            (Number.isFinite(e.bodyDetails.distanceLs) && e.bodyDetails.distanceLs >= 0)) &&
          (e.bodyDetails.landable == null || typeof e.bodyDetails.landable === 'boolean') &&
          (e.bodyDetails.terraformable == null ||
            typeof e.bodyDetails.terraformable === 'boolean'))) &&
      (!e.hgeSignals ||
        (e.category === 'hge' &&
          e.verification === 'journal' &&
          Number.isInteger(e.hgeSignals.active) &&
          e.hgeSignals.active > 0 &&
          (e.hgeSignals.expiresAt == null || Number.isFinite(e.hgeSignals.expiresAt)))) &&
      (!e.estimatedValue ||
        (Number.isFinite(e.estimatedValue.credits) &&
          e.estimatedValue.credits >= 0 &&
          e.estimatedValue.credits < 1e15))
    );
  }
  private relevant(e: NotificationEvent) {
    return (
      e.test ||
      (e.scope === this.context.scope &&
        !this.context.replay &&
        this.context.watching &&
        (e.relevance === 'commander' || !e.systemKey || e.systemKey === this.context.systemKey))
    );
  }
  receive(input: NotificationInput, now = Date.now()): NotificationRecord | undefined {
    if (
      !this.valid(input) ||
      (!input.test &&
        (input.scope !== this.context.scope || this.context.replay || !this.context.watching)) ||
      (!input.test && !this.settings.categories[input.category]) ||
      (!input.test && input.sampleCollection && !this.settings.sampleCollections)
    )
      return;
    const archive =
        this.archives[input.scope] ??
        (this.archives[input.scope] = { version: 1, records: [], seen: [] }),
      key = this.key(input);
    this.ensureVisit();
    const grouped =
      input.groupKey &&
      !input.test &&
      archive.visit?.id &&
      archive.records.find(
        (r) =>
          r.category === 'mining' &&
          r.groupKey === input.groupKey &&
          r.bodyKey === input.bodyKey &&
          r.systemKey === input.systemKey &&
          r.visitId === archive.visit?.id,
      );
    if (grouped) {
      if (grouped.dedupKey === input.dedupKey) return;
      const event: NotificationEvent = { ...input, id: grouped.id, visitId: grouped.visitId };
      // Snapshot replacement keeps source/count upgrades truthful. A body only queues once per visit.
      Object.assign(grouped, event, { read: grouped.dismissed ? grouped.read : false });
      archive.seen = [...archive.seen, key].slice(-2000);
      for (const pending of this.queue) if (pending.event.id === grouped.id) pending.event = event;
      if (this.current?.event.id === grouped.id) this.current = { ...this.current, event };
      this.accepted(grouped);
      this.change();
      return grouped;
    }
    if (!input.test && archive.seen.includes(key)) return;
    const event: NotificationEvent = {
      ...input,
      visitId: archive.visit?.id,
      id: input.id ?? globalThis.crypto.randomUUID(),
    };
    const record: NotificationRecord = { ...event, read: false, dismissed: false, receivedAt: now };
    if (!input.test) {
      archive.records = [...archive.records, record].slice(-250);
      archive.seen = [...archive.seen, key].slice(-2000);
    }
    if (
      this.settings.location === 'off' ||
      !this.relevant(event) ||
      now - Date.parse(event.timestamp) > 120000 ||
      Date.parse(event.timestamp) > now + 5000 ||
      (event.expiresAt != null && event.expiresAt <= now) ||
      this.queue.length >= 128
    ) {
      record.finishedAt = now;
      record.reason = 'History only: popup disabled, stale, irrelevant or queue limit';
    } else {
      if (event.sampleCollection && !event.test) {
        // Current sampling feedback takes precedence over older discovery cards.
        // Keep their history and replace obsolete sample steps, never replay them.
        if (this.current && !this.current.event.test)
          this.finish(now, 'Superseded by live sample collection');
        this.queue = this.queue.filter((p) => {
          if (!p.event.sampleCollection) return true;
          this.historyFinish(p.event, now, 'Superseded by newer sample');
          return false;
        });
      }
      this.queue.push({ event, queuedAt: now, sequence: ++this.sequence });
    }
    this.accepted(record);
    this.change();
    return record;
  }
  activateGame(id: string, now = Date.now()) {
    if (this.current?.event.id !== id || !this.current.awaitingGame) return;
    this.current = {
      ...this.current,
      awaitingGame: false,
      startedAt: now,
      until: now + this.settings.duration * 1000,
    };
    this.change();
  }
  overlayFailed(id: string, now = Date.now()) {
    if (this.current?.event.id !== id || !this.current.awaitingGame) return;
    if (this.current.surfaces.app && !this.current.event.test) {
      this.current = {
        ...this.current,
        awaitingGame: false,
        surfaces: { app: true, game: false },
        startedAt: now,
        until: now + this.settings.duration * 1000,
      };
      this.change();
    } else this.finish(now, 'Game display preparation unavailable');
  }
  advance(now: number, appVisible: boolean, gameAvailable: boolean, requiresGameHandshake = false) {
    if (this.current?.awaitingGame && now >= this.current.until)
      this.overlayFailed(this.current.event.id, now);
    if (this.current && now >= this.current.until) this.finish(now, 'Display duration complete');
    if (this.current) return;
    const previousLength = this.queue.length;
    this.queue = this.queue.filter((p) => {
      if (
        !this.relevant(p.event) ||
        (p.event.expiresAt != null && p.event.expiresAt <= now) ||
        now - p.queuedAt > 30000
      ) {
        this.historyFinish(p.event, now, 'Relevance expired or no display surface');
        return false;
      }
      return true;
    });
    if (previousLength !== this.queue.length) this.change();
    const surfacesFor = (event: NotificationEvent) => ({
      app:
        appVisible &&
        event.delivery?.app !== false &&
        ['app', 'both'].includes(this.settings.location),
      game:
        gameAvailable &&
        event.delivery?.game !== false &&
        this.settings.overlay.enabled &&
        ['game', 'both'].includes(this.settings.location),
    });
    const eligible = this.queue.filter((p) =>
      p.event.test
        ? surfacesFor(p.event).game
        : surfacesFor(p.event).app || surfacesFor(p.event).game,
    );
    if (!eligible.length) return;
    // At most two urgent presentations before the oldest waiting event; ageing also wins after 10s.
    const oldest = eligible.reduce((a, b) => (a.sequence < b.sequence ? a : b)),
      urgent =
        eligible.find((p) => p.event.sampleCollection) ??
        eligible.find((p) => p.event.severity === 'high');
    const chosen =
      eligible.find((p) => p.event.sampleCollection) ??
      (now - oldest.queuedAt >= 10000 || this.urgentStreak >= 2 ? oldest : (urgent ?? oldest));
    this.queue = this.queue.filter((p) => p !== chosen);
    this.urgentStreak = chosen.event.severity === 'high' ? this.urgentStreak + 1 : 0;
    const surfaces = surfacesFor(chosen.event);
    this.current = {
      event: chosen.event,
      startedAt: now,
      awaitingGame: requiresGameHandshake && surfaces.game,
      until: now + (requiresGameHandshake && surfaces.game ? 5000 : this.settings.duration * 1000),
      surfaces: chosen.event.test ? { app: false, game: true } : surfaces,
    };
    this.change();
  }
  private historyFinish(e: NotificationEvent, now: number, reason: string) {
    const r = this.archives[e.scope]?.records.find((r) => r.id === e.id);
    if (r) {
      r.finishedAt = now;
      r.reason = reason;
    }
  }
  finish(now = Date.now(), reason = 'Popup dismissed') {
    if (this.current) {
      this.historyFinish(this.current.event, now, reason);
      this.current = null;
      this.change();
    }
  }
  read(scope: string, id: string) {
    const r = this.archives[scope]?.records.find((r) => r.id === id);
    if (r) {
      r.read = true;
      this.change();
    }
  }
  dismiss(scope: string, id: string, now = Date.now()) {
    const r = this.archives[scope]?.records.find((r) => r.id === id);
    if (r) {
      r.dismissed = true;
      r.finishedAt ??= now;
      this.queue = this.queue.filter((p) => p.event.id !== id);
      if (this.current?.event.id === id) this.finish(now, 'Dismissed from history');
      this.change();
    }
  }
  clearVisit(scope: string, category?: NotificationCategory) {
    const archive = this.archives[scope],
      visitId = archive?.visit?.id;
    if (!archive || !visitId) return;
    const matches = (event: NotificationEvent) =>
      event.scope === scope &&
      event.visitId === visitId &&
      (!category || event.category === category);
    archive.records = archive.records.filter((r) => !matches(r));
    this.queue = this.queue.filter((p) => !matches(p.event));
    if (this.current && matches(this.current.event)) this.current = null;
    this.change();
  }
  clear(scope: string) {
    const a = this.archives[scope];
    if (!a) return;
    a.records = [];
    this.queue = this.queue.filter((p) => p.event.scope !== scope);
    if (this.current?.event.scope === scope) this.current = null;
    this.change();
  }
}
