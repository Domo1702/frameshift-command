import { translator } from '../../localization/i18n';
import { english } from '../../localization/catalogues';
import { renderNotificationCopy } from '../notification-copy';
import { messageText, readLocalizedMessage } from '../../localization/messages';
import { englishLocale, isLocale } from '../../localization/locale-registry';
import type { Notice } from './production';

export function tHud(
  key: keyof typeof english.overlay.liveHud,
  arguments_: { value?: string } = {},
  locale?: string,
): string {
  const engine = translator.engine;
  return engine.isInitialized
    ? engine.t(`overlay:liveHud.${key}`, { ...arguments_, ...(locale ? { lng: locale } : {}) })
    : english.overlay.liveHud[key].replace('{{value}}', arguments_.value ?? '—');
}

export function hudNoticeCopy(notice: Notice) {
  const engine = translator.engine;
  const locale = engine.language;
  if (!isLocale(locale) || locale === englishLocale)
    return { title: notice.title, detail: notice.message };
  const visual = renderNotificationCopy({ title: notice.localizedTitle }, engine, locale);
  const detail = readLocalizedMessage(notice.localizedDetail);
  return {
    title: visual.title ?? notice.title,
    detail:
      detail?.messageKey === 'notifications:operations.hullAt'
        ? messageText(engine, locale, detail)
        : notice.message,
  };
}
