import { record } from './source-row';
import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { command, desktop } from './bridge';
import { useApp } from './store';
import { validateTarget, type SurfaceTarget } from './surface-navigation';
import type { Snapshot } from './types';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
export type SurfaceSettings = {
  arrival: number;
  compact: boolean;
  alwaysOnTop: boolean;
  restore: boolean;
};
export type SurfaceState = {
  snapshot: Snapshot | null;
  commanderId: string;
  target: SurfaceTarget | null;
  settings: SurfaceSettings;
  exobiologyId?: string | null;
};
const defaults: SurfaceSettings = {
  arrival: 100,
  compact: false,
  alwaysOnTop: false,
  restore: false,
};
function settingsValue(raw: unknown): SurfaceSettings {
  const s = record(raw) ?? {};
  return {
    arrival:
      typeof s.arrival === 'number' &&
      Number.isFinite(s.arrival) &&
      s.arrival >= 10 &&
      s.arrival <= 1000
        ? s.arrival
        : 100,
    alwaysOnTop: s.alwaysOnTop === true,
    compact: s.compact === true,
    restore: s.restore === true,
  };
}
export const surfacePreference = (id: string, demo: boolean) =>
  `surface_target:${demo ? 'simulated' : 'local'}:${id}`;
async function readState(): Promise<SurfaceState> {
  if (desktop) {
    const raw = await command<SurfaceState>('get_surface_state');
    return {
      ...raw,
      target: validateTarget(raw.target),
      settings: settingsValue(raw.settings),
    };
  }
  const store = useApp.getState(),
    snapshot = store.snapshot;
  const commanderId =
    store.selected && snapshot?.state.commanders[store.selected]
      ? store.selected
      : (snapshot?.state.active ?? '');
  const [target, settings, exobiologyId] = await Promise.all([
    command<unknown>('get_preference', {
      key: surfacePreference(commanderId, snapshot?.demo ?? true),
    }),
    command<Partial<SurfaceSettings>>('get_preference', { key: 'surface_settings' }),
    command<string | null>('get_preference', {
      key: `exobiology_target:${snapshot?.demo ? 'simulated' : 'local'}:${commanderId}`,
    }),
  ]);
  return {
    snapshot,
    commanderId,
    target: validateTarget(target),
    settings: settingsValue(settings),
    exobiologyId,
  };
}
const changed = () => window.dispatchEvent(new Event('surface-state'));
export function useSurfaceState() {
  const [state, setState] = useState<SurfaceState>({
      snapshot: null,
      commanderId: '',
      target: null,
      settings: defaults,
    }),
    [error, setError] = useState('');
  useEffect(() => {
    let disposed = false,
      revision = 0;
    let unlisten: (() => void) | undefined;
    const refresh = () => {
      const ticket = ++revision;
      void readState()
        .then((value) => {
          if (!disposed && ticket === revision) {
            setState(value);
            setError('');
          }
        })
        .catch((e) => {
          if (!disposed) setError(localizedErrorText(translator.engine, e));
        });
    };
    refresh();
    if (desktop)
      void listen<SurfaceState>('surface-state', (event) => {
        revision++;
        if (!disposed)
          setState({
            ...event.payload,
            target: validateTarget(event.payload.target),
            settings: settingsValue(event.payload.settings),
          });
      }).then((stop) => {
        if (disposed) stop();
        else {
          unlisten = stop;
          refresh();
        }
      });
    const stop = useApp.subscribe((s, prev) => {
      if ((!desktop && s.snapshot !== prev.snapshot) || s.selected !== prev.selected) refresh();
    });
    window.addEventListener('surface-state', refresh);
    return () => {
      disposed = true;
      revision++;
      stop();
      unlisten?.();
      window.removeEventListener('surface-state', refresh);
    };
  }, []);
  return { ...state, error };
}
export async function trackSurface(
  commanderId: string,
  demo: boolean,
  target: SurfaceTarget | null,
) {
  if (desktop) await command('set_surface_target', { commanderId, demo, target });
  else {
    await command('set_preference', { key: surfacePreference(commanderId, demo), value: target });
    changed();
  }
}
export async function surfaceWindow(action: 'open' | 'close' | 'minimize', mode?: 'exobiology') {
  if (desktop) return command('surface_window', { action, mode });
  if (action === 'open')
    throw new Error(
      'The independent Surface Tracker window is available in the Windows app. Browser replay can preview it below.',
    );
}
export async function trackExobiology(commanderId: string, demo: boolean, id: string | null) {
  if (desktop) await command('set_exobiology_target', { commanderId, demo, id });
  else {
    await command('set_preference', {
      key: `exobiology_target:${demo ? 'simulated' : 'local'}:${commanderId}`,
      value: id,
    });
    changed();
  }
}
export async function saveSurfaceSettings(settings: SurfaceSettings) {
  if (desktop) await command('set_surface_settings', { settings });
  else {
    await command('set_preference', { key: 'surface_settings', value: settings });
    changed();
  }
}
