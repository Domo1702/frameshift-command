import type { i18n } from 'i18next';
import type { LocalizedMessage } from '../lib/generated/LocalizedMessage';
import { record } from '../lib/source-row';
import { formatters } from './formatters';
import type { LocaleId } from './locale-registry';

/** Keep presentation arguments separate from the event's identity, severity and delivery. */
export function messageText(engine: i18n, locale: LocaleId, message: LocalizedMessage): string {
  const t = engine.getFixedT(null, ['notifications', 'speech', 'errors']);
  switch (message.messageKey) {
    case 'notifications:hull.title':
      return t('hull.title');
    case 'notifications:hull.message':
      return t('hull.message', {
        percent: formatters(locale).percentage(message.arguments.percent),
      });
    case 'notifications:operations.hullAt':
      return t('operations.hullAt', {
        percent: formatters(locale).percentage(message.arguments.percent),
      });
    case 'errors:language.unavailable':
    case 'errors:language.mainWindow':
    case 'errors:language.unsupported':
      return t(message.messageKey);
    case 'speech:hull':
      return t('speech:hull');
  }
}

/** Treat IPC and restored history as untrusted even when their TypeScript binding is typed. */
export function readLocalizedMessage(value: unknown): LocalizedMessage | undefined {
  const entry = record(value);
  const messageKey = entry?.messageKey;
  switch (messageKey) {
    case 'notifications:hull.title':
    case 'speech:hull':
    case 'errors:language.unavailable':
    case 'errors:language.mainWindow':
    case 'errors:language.unsupported':
      return { messageKey };
    case 'notifications:hull.message':
    case 'notifications:operations.hullAt': {
      const percent = record(entry?.arguments)?.percent;
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        return { messageKey, arguments: { percent } };
      }
    }
  }
}
