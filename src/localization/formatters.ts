import { englishLocale, type LocaleId } from './locale-registry';

/**
 * The formatting locale English numbers and dates use. FrameShift's English has always shown Irish formats (day before
 * month, 24-hour clock, comma thousands), whatever the operating system's own locale is.
 */
export const englishFormats = 'en-IE';
type FormattingLocale = LocaleId | typeof englishFormats;

/**
 * {@link formatters} for a display language, with English in {@link englishFormats}. Components read it through
 * `useDisplayFormat()`, which re-renders them when the language changes.
 */
export const displayFormat = (language: LocaleId) =>
  formatters(language === englishLocale ? englishFormats : language);

const numbers = new Map<string, Intl.NumberFormat>();
const dates = new Map<string, Intl.DateTimeFormat>();
const missing = '—';
const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function number(
  locale: FormattingLocale,
  value: number | null | undefined,
  options: Intl.NumberFormatOptions,
) {
  if (!finite(value)) return missing;
  const key = locale + JSON.stringify(options);
  let formatter = numbers.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    numbers.set(key, formatter);
  }
  return formatter.format(value);
}

function date(
  locale: FormattingLocale,
  value: string | Date | number | null | undefined,
  options: Intl.DateTimeFormatOptions,
) {
  if (value == null) return missing;
  const time = new Date(value);
  if (!Number.isFinite(time.getTime())) return missing;
  const key = locale + JSON.stringify(options);
  let formatter = dates.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    dates.set(key, formatter);
  }
  return formatter.format(time);
}

/**
 * Number and date formats for `locale`; a missing or non-finite value reads "—". `ratio` and `percentage` show up to
 * one decimal, or exactly `digits` decimals when given.
 */
export function formatters(locale: FormattingLocale) {
  const decimal = (n: number | null | undefined) => number(locale, n, { maximumFractionDigits: 2 });
  const percent = (n: number | null | undefined, digits?: number) =>
    number(
      locale,
      n,
      digits === undefined
        ? { style: 'percent', maximumFractionDigits: 1 }
        : { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits },
    );
  const units = (n: number | null | undefined, unit: string) =>
    finite(n) ? decimal(n) + '\u00a0' + unit : missing;
  return {
    integer: (n: number | null | undefined) => number(locale, n, { maximumFractionDigits: 0 }),
    fixed: (n: number, digits: number) =>
      number(locale, n, {
        useGrouping: false,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    coordinate: (n: number | null | undefined) =>
      number(locale, n, { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    decimal,
    ratio: (n: number | null | undefined, digits?: number) => percent(n, digits),
    percentage: (n: number | null | undefined, digits?: number) =>
      percent(finite(n) ? n / 100 : null, digits),
    date: (value: string | Date | number | null | undefined, timeZone?: 'UTC') =>
      date(locale, value, { dateStyle: 'medium', timeZone }),
    time: (value: string | Date | number | null | undefined, timeZone?: 'UTC') =>
      date(locale, value, { timeStyle: 'short', timeZone }),
    /** A date in figures (`8/12/2026` in English). */
    numericDate: (value: string | Date | number | null | undefined) =>
      date(locale, value, { year: 'numeric', month: 'numeric', day: 'numeric' }),
    /** A time of day to the second (`17:05:09`). */
    timeOfDay: (value: string | Date | number | null | undefined) =>
      date(locale, value, { hour: 'numeric', minute: 'numeric', second: 'numeric' }),
    timestamp: (value: string | Date | number | null | undefined) =>
      date(locale, value, {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      }),
    duration: (seconds: number | null | undefined) => units(seconds, 's'),
    credits: (n: number | null | undefined) => units(n, 'Cr'),
    distance: (n: number | null | undefined, unit: 'm' | 'km' | 'Ls' | 'Mm' = 'km') =>
      units(n, unit),
    lightYears: (n: number | null | undefined) => units(n, 'ly'),
    mass: (n: number | null | undefined, unit: 't' | 'kg' = 't') => units(n, unit),
    temperature: (n: number | null | undefined, unit: 'K' | '°C' | '°F' = 'K') => units(n, unit),
    speed: (n: number | null | undefined, unit: 'm/s' | 'km/s' = 'm/s') => units(n, unit),
  };
}
