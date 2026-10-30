import type { Commander } from './types';
export const notificationSystemKey = (c?: Commander) =>
  String(c?.system?.SystemAddress ?? c?.system?.StarSystem ?? '');
import { create } from 'zustand';
import { command, desktop } from './bridge';
import {
  NotificationManager,
  normalizeNotificationSettings,
  type NotificationArchive,
  type NotificationInput,
  type NotificationSettings,
} from './notification-core';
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
const writes = new Map<string, Promise<unknown>>(),
  saved = new Map<string, string>(),
  loads = new Map<string, Promise<void>>();
function persist(key: string, value: unknown) {
  const serialized = JSON.stringify(value);
  if (saved.get(key) === serialized) return;
  saved.set(key, serialized);
  const next = (writes.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(() => command('set_preference', { key, value }))
    .catch((e) => {
      saved.delete(key);
      useNotifications.setState({
        error: `Notification history/settings could not be saved: ${String(e)}`,
      });
    });
  writes.set(key, next);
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
      useNotifications.setState({ error: `Voice announcement: ${String(e)}` });
      return false;
    });
    voiceDecisions.set(event.id, decision);
    if (voiceDecisions.size > 1000) voiceDecisions.delete(voiceDecisions.keys().next().value!);
  },
);
export async function loadNotifications(scope: string) {
  if (loads.has(scope)) return loads.get(scope)!;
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
      useNotifications.setState({ error: `Could not load notification history: ${String(e)}` });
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
        error: String(e),
      },
    });
  }
}
