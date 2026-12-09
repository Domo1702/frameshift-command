import type { Commander } from './types';
export const notificationSystemKey = (c?: Commander) =>
  String(c?.system?.SystemAddress ?? c?.system?.StarSystem ?? '');
import { create } from 'zustand';
import { command, desktop } from './bridge';
import { serialQueue } from './serial-queue';
import {
  NotificationManager,
  normalizeNotificationSettings,
  type NotificationArchive,
  type NotificationInput,
  type NotificationCurrent,
  type NotificationSettings,
} from './notification-core';
import { failureText, localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
export * from './notification-core';
export type OverlayStatus = {
  supported: boolean;
  gameDetected: boolean;
  gameAvailable: boolean;
  displays: { id: string; label: string }[];
  error?: string;
  limits?: string;
};
export const useNotifications = create<{
  revision: number;
  ready: boolean;
  error: string;
  overlay: OverlayStatus;
}>(() => ({
  revision: 0,
  ready: false,
  error: '',
  overlay: { supported: false, gameDetected: false, gameAvailable: false, displays: [] },
}));
let settingsLoad: Promise<void> | undefined;
const writes = serialQueue(),
  saved = new Map<string, string>(),
  loads = new Map<string, Promise<void>>();
function persist(key: string, value: unknown) {
  const serialized = JSON.stringify(value);
  if (saved.get(key) === serialized) return;
  saved.set(key, serialized);
  void writes
    .run(key, () => command('set_preference', { key, value }))
    .catch((e) => {
      saved.delete(key);
      useNotifications.setState({
        error: failureText(translator.engine, 'errors:storage.notificationsSave', e),
      });
    });
}
const voiceDecisions = new Map<string, Promise<boolean>>();
export async function notificationBeep(id: string) {
  if (!desktop) return;
  if (await voiceDecisions.get(id)) return;
  await command('notification_sound', { id });
}
export const notificationManager = new NotificationManager(
  () => {
    useNotifications.setState({ revision: notificationManager.revision });
    if (!useNotifications.getState().ready) return;
    persist('notifications_settings_v1', notificationManager.settings);
    for (const [scope, archive] of Object.entries(notificationManager.archives))
      persist(`notifications_history_v1:${scope}`, archive);
  },
  (event) => {
    if (!desktop || event.test) return;
    // Hand off the accepted event once, independently of visibility and popup duration.
    const decision = command<boolean>('voice_enqueue', { event }).catch((e) => {
      useNotifications.setState({
        error: failureText(translator.engine, 'errors:storage.voiceAnnouncement', e),
      });
      return false;
    });
    voiceDecisions.set(event.id, decision);
    const oldest = voiceDecisions.keys().next();
    if (voiceDecisions.size > 1000 && !oldest.done) voiceDecisions.delete(oldest.value);
  },
);
export async function loadNotifications(scope: string) {
  const loading = loads.get(scope);
  if (loading) return loading;
  const job = (async () => {
    try {
      if (!useNotifications.getState().ready) {
        settingsLoad ??= (async () => {
          const raw = await command<NotificationSettings | null>('get_preference', {
            key: 'notifications_settings_v1',
          });
          notificationManager.settings = normalizeNotificationSettings(raw);
          saved.set('notifications_settings_v1', JSON.stringify(notificationManager.settings));
          useNotifications.setState({ ready: true });
        })().finally(() => {
          settingsLoad = undefined;
        });
        await settingsLoad;
      }
      if (!notificationManager.archives[scope]) {
        const key = `notifications_history_v1:${scope}`,
          raw = await command<NotificationArchive | null>('get_preference', { key });
        notificationManager.restore(scope, raw);
      }
    } catch (e) {
      useNotifications.setState({
        error: failureText(translator.engine, 'errors:storage.notificationsLoad', e),
      });
    }
  })();
  loads.set(scope, job);
  await job;
  loads.delete(scope);
}
export async function emitNotification(event: NotificationInput) {
  await loadNotifications(event.scope);
  if (!useNotifications.getState().ready || !notificationManager.archives[event.scope]) return;
  notificationManager.receive(event);
}
export function updateNotificationSettings(patch: Partial<NotificationSettings>) {
  notificationManager.setSettings(
    normalizeNotificationSettings({
      ...notificationManager.settings,
      ...patch,
      overlay: { ...notificationManager.settings.overlay, ...patch.overlay },
      categories: { ...notificationManager.settings.categories, ...patch.categories },
    }),
  );
}
export async function refreshOverlayStatus() {
  if (!desktop) return;
  try {
    const overlay = await command<OverlayStatus>('notification_overlay_status');
    useNotifications.setState({ overlay });
  } catch (e) {
    useNotifications.setState({
      overlay: {
        supported: false,
        gameDetected: false,
        gameAvailable: false,
        displays: [],
        error: localizedErrorText(translator.engine, e),
      },
    });
  }
}

/** A notice as the game overlay shows it, with the overlay's own settings. */
export type OverlayPresentation = NotificationCurrent & {
  settings: NotificationSettings['overlay'];
};
/** The game overlay's state, read fresh (delivery checks the game is in front at that moment). */
export const readOverlayStatus = () => command<OverlayStatus>('notification_overlay_status');
/** Shows a notice on the game overlay, or clears it with null; true when the overlay can show it. */
export const presentOnOverlay = (presentation: OverlayPresentation | null) =>
  command<boolean>('notification_overlay_present', { presentation });
/** The overlay window reports that it is ready (null) or showing the notice with this id. */
export const overlayReady = (id: string | null) =>
  command<void>('notification_overlay_ready', { id });
