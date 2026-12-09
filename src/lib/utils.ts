import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { translator } from '../localization/i18n';
import { englishLocale, isLocale, type LocaleId } from '../localization/locale-registry';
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
 * The display language to format numbers and dates in, or undefined while it is English: English keeps the formats it
 * always had (`en-IE` here, the system's elsewhere). Text that leaves the screen (speech, Elite Intel, saved data)
 * does not use it.
 */
export function displayLocale(): LocaleId | undefined {
  const language = translator.engine.language;
  return isLocale(language) && language !== englishLocale ? language : undefined;
}
/** A word from the common catalogue in the display language; English before the catalogues are loaded. */
function commonWord(key: 'status.unknown' | 'format.notObserved', english: string) {
  return translator.engine.isInitialized ? translator.engine.t(key, { ns: 'common' }) : english;
}
const numberFormats = new Map<string, Intl.NumberFormat>();
export const formatNumber = (n?: number | null) => {
  if (n == null) return commonWord('status.unknown', 'Unknown');
  const locale = displayLocale() ?? 'en-IE';
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    numberFormats.set(locale, format);
  }
  return format.format(n);
};
export const formatTime = (s?: string | null) =>
  s
    ? new Date(s).toLocaleString(displayLocale() ?? 'en-IE')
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
export const humanize = (s?: string | null) =>
  s
    ? s
        .replace(/^\$/, '')
        .replace(/;$/, '')
        .replace(/SYSTEM_SECURITY_|economy_|USS_Type_/g, '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (x) => x.toUpperCase())
    : 'Unknown';
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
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
