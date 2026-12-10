import { useSyncExternalStore } from 'react';
import { listen } from '@tauri-apps/api/event';
import { command, desktop } from '../lib/bridge';
import type { LanguagePreferences } from '../lib/generated/LanguagePreferences';
import type { LocalizationSnapshot } from '../lib/generated/LocalizationSnapshot';
import { englishSnapshot, isSnapshot, localeEvent } from './contract';
import { translator, localizationDiagnostics } from './i18n';
import { englishLocale, isLocale, localeInfo } from './locale-registry';
import { previewLanguageKey } from './preview';

type Transport = {
  read: () => Promise<unknown>;
  write: (preferences: LanguagePreferences) => Promise<unknown>;
  subscribe: (callback: (value: unknown) => void) => Promise<() => void>;
};
type Translation = Pick<typeof translator, 'initialize' | 'change'>;

/** A single revision stream per webview. A listener is installed before the initial read. */
export function createLocaleSession(
  transport: Transport,
  translation: Translation,
  applyDocument: (snapshot: LocalizationSnapshot) => void,
  report = localizationDiagnostics(import.meta.env.DEV),
) {
  let snapshot = englishSnapshot;
  let newest = snapshot;
  let listening: (() => void) | undefined;
  let active = false;
  let stopped = false;
  let pseudoEnabled = false;
  let prepared: Promise<void> | undefined;
  let started: Promise<void> | undefined;
  let applying = Promise.resolve();
  let writes = Promise.resolve();
  const subscribers = new Set<() => void>();

  function accept(value: unknown) {
    if (!active) return applying;
    if (!isSnapshot(value)) {
      report('invalid-locale-state');
      return applying;
    }
    if (value.revision <= newest.revision) return applying;
    newest = value;
    applying = applying
      .then(async () => {
        if (!active || value !== newest) return;
        const locale =
          !pseudoEnabled && isLocale(value.applicationLocale)
            ? value.applicationLocale
            : englishLocale;
        let next = pseudoEnabled ? { ...value, applicationLocale: englishLocale } : value;
        try {
          await translation.change(locale);
        } catch {
          report('could-not-change-language:' + locale);
          await translation.change(englishLocale);
          next = { ...value, applicationLocale: englishLocale };
        }
        if (!active || next.revision !== newest.revision) return;
        snapshot = next;
        applyDocument(snapshot);
        for (const listener of subscribers) listener();
      })
      .catch(() => report('could-not-apply-language'));
    return applying;
  }

  function prepare(pseudo = false) {
    if (!prepared) {
      pseudoEnabled = pseudo;
      prepared = translation.initialize(englishLocale, pseudo);
    }
    return prepared;
  }

  return {
    prepare,
    start(pseudo = false) {
      started ??= (async () => {
        await prepare(pseudo);
        if (stopped) return;
        active = true;
        try {
          const off = await transport.subscribe((value) => {
            void accept(value);
          });
          if (stopped) {
            off();
            return;
          }
          listening = off;
        } catch {
          report('could-not-subscribe-to-locale');
        }
        try {
          await accept(await transport.read());
        } catch {
          report('could-not-read-locale');
        }
        await applying;
      })();
      return started;
    },
    stop: () => {
      stopped = true;
      active = false;
      listening?.();
      listening = undefined;
    },
    get: () => snapshot,
    subscribe: (listener: () => void) => {
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    },
    save(patch: Partial<LanguagePreferences>) {
      const result = writes.then(async () => {
        const response = await transport.write({ ...newest.preferences, ...patch });
        if (!isSnapshot(response)) throw new Error('Invalid language settings response');
        await accept(response);
      });
      // WHY: a failed save must not block a later valid user edit.
      writes = result.catch(() => undefined);
      return result;
    },
  };
}

const transport: Transport = {
  read: () => command('get_localization'),
  write: (preferences) => command('set_localization', { preferences }),
  subscribe: async (callback) => {
    if (desktop) return listen<unknown>(localeEvent, ({ payload }) => callback(payload));
    const onStorage = (event: StorageEvent) => {
      if (event.key === previewLanguageKey) {
        void command('get_localization')
          .then(callback)
          .catch(() => callback(null));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  },
};

export const localization = createLocaleSession(transport, translator, (snapshot) => {
  const locale = isLocale(snapshot.applicationLocale) ? snapshot.applicationLocale : englishLocale;
  document.documentElement.lang = locale;
  document.documentElement.dir = localeInfo(locale).direction;
});
export const useLocalization = () => useSyncExternalStore(localization.subscribe, localization.get);
