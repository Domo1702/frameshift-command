import type { i18n } from 'i18next';
import { displayFormat } from '../localization/formatters';
import type { LocaleId } from '../localization/locale-registry';
import copy from '../localization/locales/en-GB/notifications.json';
import { record } from './source-row';

type Key =
  | 'hull.title'
  | `operations.${keyof typeof copy.operations}`
  | `events.${keyof typeof copy.events}`;
type Template = { key: Key; values?: Record<string, number | string> };

/** Optional alongside the original copy in the existing archive and overlay event. */
export type NotificationCopy = { title?: Key; detail?: Template };

function master(key: string) {
  if (key === 'hull.title') return copy.hull.title;
  const [group, entry, extra] = key.split('.');
  if (extra || !entry || (group !== 'operations' && group !== 'events')) return undefined;
  const messages: Record<string, string> = copy[group];
  return Object.hasOwn(messages, entry) ? messages[entry] : undefined;
}

/** Archived or IPC data can fail independently of the notification's identity and state. */
export function renderNotificationCopy(data: unknown, engine: i18n, locale: LocaleId) {
  const entry = record(data);
  const args = record(entry?.detail);
  const t = engine.getFixedT(locale, 'notifications');
  const render = (key: unknown, value: unknown): string | undefined => {
    if (typeof key !== 'string') return undefined;
    const source = master(key);
    if (!source) return undefined;
    const input = record(value);
    const values: Record<string, string> = {};
    for (const [, name] of source.matchAll(/{{([A-Za-z]\w*)}}/g)) {
      const item = input && Object.hasOwn(input, name) ? input[name] : undefined;
      if (typeof item === 'number' && Number.isFinite(item)) {
        values[name] = displayFormat(locale).decimal(item);
      } else if (typeof item === 'string' && item.length <= 800) {
        values[name] = item;
      } else {
        return undefined;
      }
    }
    return t(key as Key, { ...values, defaultValue: source });
  };
  return { title: render(entry?.title, undefined), detail: render(args?.key, args?.values) };
}
