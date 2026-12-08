import type { LocaleId } from './locale-registry';

const numbers = new Map<string, Intl.NumberFormat>();
const dates = new Map<string, Intl.DateTimeFormat>();
const missing = '—';
const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function number(
  locale: LocaleId,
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
  locale: LocaleId,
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

export function formatters(locale: LocaleId) {
  const decimal = (n: number | null | undefined) => number(locale, n, { maximumFractionDigits: 2 });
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
    ratio: (n: number | null | undefined) =>
      number(locale, n, { style: 'percent', maximumFractionDigits: 1 }),
    percentage: (n: number | null | undefined) =>
      number(locale, finite(n) ? n / 100 : null, { style: 'percent', maximumFractionDigits: 1 }),
    date: (value: string | Date | number | null | undefined, timeZone?: 'UTC') =>
      date(locale, value, { dateStyle: 'medium', timeZone }),
    time: (value: string | Date | number | null | undefined, timeZone?: 'UTC') =>
      date(locale, value, { timeStyle: 'short', timeZone }),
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
