import { create } from 'zustand';
import type { StateStorage } from 'zustand/middleware';
import { command, desktop } from './bridge';
import { serialQueue } from './serial-queue';
import { failureText } from './localized-text';
import { translator } from '../localization/i18n';

/**
 * Where the persisted UI stores keep their settings (maintainer decision D5): the desktop app's SQLite database,
 * under `ui:<store name>`, so they are part of a backup and survive a WebView reset. The browser preview keeps using
 * WebView storage. Preview and stable builds have separate databases, so their settings stay separate.
 */
export const persistedStores = [
  'frameshift-ui-v1',
  'frameshift-explorer-v1',
  'frameshift-hge-operations-v1',
  'frameshift-mining-console-v1',
  'frameshift-ships-studio-v1',
  'frameshift-system-intelligence-v1',
] as const;

const key = (name: string) => `ui:${name}`;
const cache = new Map<string, string>();
const readable = new Set<string>();
const writes = serialQueue();

/** The last settings save or load failure, for the app to show. */
const report = (failure: 'settingsLoad' | 'settingsMigrate' | 'settingsSave', e: unknown) =>
  useSettingsStorage.setState({
    error: failureText(translator.engine, `errors:storage.${failure}`, e),
  });
export const useSettingsStorage = create<{ error: string; hydrated: boolean }>(() => ({
  error: '',
  hydrated: !desktop,
}));
let loaded = false;

/**
 * Reads persisted settings before enabling persistence writes from the mounted shell. A store that has
 * nothing in SQLite yet is migrated once from WebView storage; when both exist, SQLite wins.
 */
export async function loadSettings(): Promise<void> {
  if (!desktop) return;
  await Promise.all(
    persistedStores.map(async (name) => {
      const legacy = localStorage.getItem(name);
      let stored: unknown;
      try {
        stored = await command<unknown>('get_preference', { key: key(name) });
        readable.add(name);
      } catch (e) {
        // WHY: without the database, the old WebView copy is the best available; it is kept for a later migration.
        if (legacy !== null) cache.set(name, legacy);
        report('settingsLoad', e);
        return;
      }
      if (stored != null) {
        cache.set(name, JSON.stringify(stored));
        if (legacy !== null) localStorage.removeItem(name);
        return;
      }
      if (legacy === null) return;
      cache.set(name, legacy);
      try {
        const value: unknown = JSON.parse(legacy);
        await command('set_preference', { key: key(name), value });
        localStorage.removeItem(name);
      } catch (e) {
        report('settingsMigrate', e);
      }
    }),
  );
  loaded = true;
}

/** Storage for zustand `persist`: memory first (filled by `loadSettings`), written through to SQLite in order. */
export const settingsStorage: StateStorage = {
  getItem: (name) => (desktop ? (cache.get(name) ?? null) : localStorage.getItem(name)),
  setItem: (name, value) => {
    if (!desktop) return localStorage.setItem(name, value);
    // Zustand persists on every set, including navigation. The shell can navigate during startup.
    if (!loaded || !readable.has(name)) return;
    cache.set(name, value);
    const parsed: unknown = JSON.parse(value);
    void writes
      .run(name, () => command('set_preference', { key: key(name), value: parsed }))
      .then(() => useSettingsStorage.setState({ error: '' }))
      .catch((e) => report('settingsSave', e));
  },
  removeItem: (name) => {
    if (!desktop) return localStorage.removeItem(name);
    if (!loaded || !readable.has(name)) return;
    cache.delete(name);
    void writes
      .run(name, () => command('set_preference', { key: key(name), value: null }))
      .catch((e) => report('settingsSave', e));
  },
};
