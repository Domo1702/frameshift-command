import { command } from './bridge';

/**
 * A stored preference: whatever was saved under `key`, or null when nothing was. The backend stores JSON as given, so
 * callers check the value's shape before using it.
 */
export function readPreference(key: string): Promise<unknown> {
  return command<unknown>('get_preference', { key });
}

/** Stores `value` under `key` (at most 100 characters; the backend refuses values over 1 MB). */
export function savePreference(key: string, value: unknown): Promise<void> {
  return command<void>('set_preference', { key, value });
}
