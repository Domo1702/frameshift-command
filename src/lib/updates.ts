import type { DownloadEvent } from '@tauri-apps/plugin-updater';
import { desktop } from './bridge';
import { previewBuild } from './build-info';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';

export type UpdatePackage = {
  version: string;
  body?: string;
  date?: string;
  download: (
    onEvent: (event: DownloadEvent) => void,
    options: { timeout: number },
  ) => Promise<void>;
  install: () => Promise<void>;
  close: () => Promise<void>;
};
export type UpdateState = {
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'installing' | 'error';
  available: { version: string; notes: string; date?: string } | null;
  downloaded: number;
  total?: number;
  checkedAt?: number;
  error?: string;
  dismissed: boolean;
  automatic: boolean;
};
const preferenceKey = 'frameshift-updates-v1';
export const updateInterval = 6 * 60 * 60 * 1000;

// The native plugin owns version comparison, HTTPS transport and signature verification.
// No release URLs, private keys or GitHub credentials are accepted from the renderer.
export function createUpdateController(
  checker: () => Promise<UpdatePackage | null>,
  enabled = true,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
) {
  let automatic = true;
  try {
    automatic = storage?.getItem(preferenceKey) !== 'false';
  } catch {
    // WHY: browser storage can be unavailable; automatic checks then stay on, the default.
  }
  let state: UpdateState = {
    phase: 'idle',
    available: null,
    downloaded: 0,
    dismissed: false,
    automatic,
  };
  let candidate: UpdatePackage | null = null;
  let busy = false;
  const listeners = new Set<() => void>();
  const set = (changes: Partial<UpdateState>) => {
    state = { ...state, ...changes };
    listeners.forEach((listener) => listener());
  };
  const close = (value: UpdatePackage | null) => {
    void value?.close().catch(() => {});
  };
  const controller = {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    supported: enabled,
    async check(manual = false) {
      if (!enabled || busy) return;
      busy = true;
      set({ phase: 'checking', error: undefined, ...(manual ? { dismissed: false } : {}) });
      try {
        const next = await checker();
        const same = next?.version === state.available?.version;
        close(candidate);
        candidate = next;
        set({
          phase: next ? 'available' : 'current',
          available: next
            ? { version: next.version, notes: next.body || '', date: next.date }
            : null,
          checkedAt: Date.now(),
          downloaded: 0,
          total: undefined,
          dismissed: manual || !same ? false : state.dismissed,
        });
      } catch (error) {
        // WHY: A temporary network failure does not discard an already discovered update.
        set({ phase: 'error', error: localizedErrorText(translator.engine, error) });
      } finally {
        busy = false;
      }
    },
    async install() {
      if (!enabled || busy || !candidate) return;
      busy = true;
      const update = candidate;
      set({
        phase: 'downloading',
        downloaded: 0,
        total: undefined,
        error: undefined,
        dismissed: false,
      });
      try {
        await update.download(
          (event) => {
            if (event.event === 'Started') set({ total: event.data.contentLength, downloaded: 0 });
            if (event.event === 'Progress')
              set({ downloaded: state.downloaded + event.data.chunkLength });
          },
          { timeout: 180_000 },
        );
        // download() verifies the signature before resolving. Failed verification never installs.
        set({ phase: 'installing' });
        await update.install();
      } catch (error) {
        set({ phase: 'error', error: localizedErrorText(translator.engine, error) });
      } finally {
        busy = false;
      }
    },
    dismiss() {
      if (!busy) set({ dismissed: true });
    },
    setAutomatic(value: boolean) {
      try {
        storage?.setItem(preferenceKey, String(value));
      } catch {
        // WHY: browser storage can be unavailable; the choice then lasts for this session only.
      }
      set({ automatic: value });
    },
    start() {
      if (!enabled) return () => {};
      const startup = setTimeout(() => {
        if (state.automatic) void controller.check();
      }, 3000);
      const periodic = setInterval(() => {
        if (state.automatic) void controller.check();
      }, updateInterval);
      return () => {
        clearTimeout(startup);
        clearInterval(periodic);
      };
    },
  };
  return controller;
}
export const appUpdates = createUpdateController(
  async () => {
    const { check } = await import('@tauri-apps/plugin-updater');
    return check({ timeout: 30_000 });
  },
  desktop && !previewBuild,
  window.localStorage,
);
