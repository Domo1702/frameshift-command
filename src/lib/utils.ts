import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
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
export const formatNumber = (n?: number | null) =>
  n == null ? 'Unknown' : new Intl.NumberFormat('en-IE', { maximumFractionDigits: 1 }).format(n);
export const formatTime = (s?: string | null) =>
  s ? new Date(s).toLocaleString('en-IE') : 'Not observed';
export function formatTransferTime(seconds: unknown): string {
  if (
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    seconds > Number.MAX_SAFE_INTEGER
  )
    return 'Unknown';
  const minutes = Math.ceil(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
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
