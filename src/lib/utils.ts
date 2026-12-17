import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { translator } from '../localization/i18n';
import { englishLocale, isLocale, type LocaleId } from '../localization/locale-registry';
import { englishFormats } from '../localization/formatters';
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
/**
 * 32-bit FNV-1a hash of `value`, for short stable identifiers (notification ids). Hashes each code point's first
 * UTF-16 unit; keep it that way, because stored notification ids depend on it.
 */
export function fnv1a32(value: string): number {
  let hash = 2166136261;
  for (const ch of value) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash >>> 0;
}
/**
 * The display language to format numbers and dates in, or undefined while it is English. Text that leaves the screen
 * (speech, Elite Intel, saved data) does not use it. Components format through `useDisplayFormat()` instead.
 *
 * WHY: this and the formatters below read the translator's current language when they are called, not through React.
 * A component that calls them shows the new language's formats only when it re-renders, so it must subscribe to the
 * language itself (`useTranslation` or `useDisplayFormat`).
 */
export function displayLocale(): LocaleId | undefined {
  const language = translator.engine.language;
  return isLocale(language) && language !== englishLocale ? language : undefined;
}
/** A word from the common catalogue in the display language; English before the catalogues are loaded. */
export function commonWord(key: 'status.unknown' | 'format.notObserved', english: string) {
  return translator.engine.isInitialized ? translator.engine.t(key, { ns: 'common' }) : english;
}
const numberFormats = new Map<string, Intl.NumberFormat>();
export const formatNumber = (n?: number | null) => {
  if (n == null) return commonWord('status.unknown', 'Unknown');
  const locale = displayLocale() ?? englishFormats;
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    numberFormats.set(locale, format);
  }
  return format.format(n);
};
export const formatTime = (s?: string | null) =>
  s
    ? new Date(s).toLocaleString(displayLocale() ?? englishFormats)
    : commonWord('format.notObserved', 'Not observed');
export function formatTransferTime(seconds: unknown): string {
  if (
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    seconds > Number.MAX_SAFE_INTEGER
  )
    return commonWord('status.unknown', 'Unknown');
  const minutes = Math.ceil(seconds / 60);
  const parts = { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  return displayLocale()
    ? translator.engine.t('format.hoursMinutes', { ns: 'common', ...parts })
    : `${parts.hours}h ${parts.minutes}m`;
}
export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
