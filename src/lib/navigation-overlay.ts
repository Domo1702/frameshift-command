import type { NavigationTelemetry } from './generated/NavigationTelemetry';
import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { command, desktop } from './bridge';
import type { NavigationSettings, RoutePlan } from './navigation-plan';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
export type HudSettings = {
  visible: boolean;
  locked: boolean;
  clickThrough: boolean;
  mode: 'minimal' | 'ship' | 'carrier';
  width: number;
  height: number;
  scale: number;
  fontSize: number;
  opacity: number;
  hotkeys: boolean;
  toggleKey: string;
  copyKey: string;
};
export type HudView = {
  settings: HudSettings;
  commanderId: string;
  demo: boolean;
  supported: boolean;
  route?: RoutePlan | null;
  telemetry?: NavigationTelemetry | null;
  preferences?: NavigationSettings | null;
};
export const hudDefaults: HudSettings = {
  visible: false,
  locked: false,
  clickThrough: false,
  mode: 'minimal',
  width: 420,
  height: 260,
  scale: 1,
  fontSize: 16,
  opacity: 0.88,
  hotkeys: false,
  toggleKey: 'Ctrl+Alt+N',
  copyKey: 'Ctrl+Alt+C',
};
export function useNavigationHud() {
  const [view, setView] = useState<HudView>({
      settings: hudDefaults,
      commanderId: '',
      demo: false,
      supported: desktop,
    }),
    [error, setError] = useState('');
  useEffect(() => {
    let disposed = false;
    const stops: (() => void)[] = [];
    const accept = (v: HudView) => {
      if (!disposed) setView(v);
    };
    if (desktop) {
      void listen<HudView>('navigation-state', (e) => accept(e.payload))
        .then((off) => (disposed ? off() : stops.push(off)))
        .catch((e) => setError(localizedErrorText(translator.engine, e)));
      void listen<string>('navigation-hotkey-error', (e) => {
        if (!disposed) setError(e.payload);
      })
        .then((off) => (disposed ? off() : stops.push(off)))
        .catch((e) => setError(localizedErrorText(translator.engine, e)));
      void command<HudView>('get_navigation_overlay')
        .then(accept)
        .catch((e) => {
          if (!disposed) setError(localizedErrorText(translator.engine, e));
        });
    }
    return () => {
      disposed = true;
      stops.forEach((off) => off());
    };
  }, []);
  async function configure(s: HudSettings) {
    try {
      const v = await command<HudView>('configure_navigation_overlay', { value: s });
      setView(v);
      setError('');
    } catch (e) {
      setError(localizedErrorText(translator.engine, e));
    }
  }
  async function action(action: string) {
    try {
      await command('navigation_overlay_action', { action });
      setError('');
    } catch (e) {
      setError(localizedErrorText(translator.engine, e));
    }
  }
  return { view, error, configure, action };
}
