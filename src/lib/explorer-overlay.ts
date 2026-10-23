import { create } from 'zustand';
import { command, desktop } from './bridge';

export const overlayPositions = [
  'top-left',
  'top-centre',
  'top-right',
  'bottom-left',
  'bottom-centre',
  'bottom-right',
] as const;
export type OverlaySettings = {
  enabled: boolean;
  mode: 'game' | 'app' | 'both';
  position: (typeof overlayPositions)[number];
  size: 'small' | 'medium' | 'large';
  display: string;
  xOffset: number;
  yOffset: number;
};
export type OverlayConfiguration = {
  settings: OverlaySettings;
  durationSeconds: 3;
  supported: boolean;
  gameDetected: boolean;
  displays: { id: string; label: string }[];
};
export const defaultOverlaySettings: OverlaySettings = {
  enabled: true,
  mode: 'game',
  position: 'top-right',
  size: 'medium',
  display: 'game',
  xOffset: 40,
  yOffset: 20,
};
export function normalizeOverlaySettings(raw?: Partial<OverlaySettings> | null): OverlaySettings {
  const s = raw ?? {};
  const offset = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1000 ? v : fallback;
  return {
    enabled: s.enabled ?? true,
    mode: ['game', 'app', 'both'].includes(s.mode ?? '') ? s.mode! : defaultOverlaySettings.mode,
    position: overlayPositions.includes(s.position!)
      ? s.position!
      : defaultOverlaySettings.position,
    size: ['small', 'medium', 'large'].includes(s.size ?? '')
      ? s.size!
      : defaultOverlaySettings.size,
    display:
      typeof s.display === 'string' && s.display.length > 0 && s.display.length <= 200
        ? s.display
        : 'game',
    xOffset: offset(s.xOffset, 40),
    yOffset: offset(s.yOffset, 20),
  };
}
const fallback: OverlayConfiguration = {
  settings: defaultOverlaySettings,
  durationSeconds: 3,
  supported: desktop,
  gameDetected: false,
  displays: [],
};
export const useExplorerOverlay = create<{
  config: OverlayConfiguration;
  loaded: boolean;
  busy: boolean;
  error: string;
}>()(() => ({ config: fallback, loaded: false, busy: false, error: '' }));
let loading: Promise<void> | undefined;
export function loadExplorerOverlay(refresh = false) {
  if (!refresh && useExplorerOverlay.getState().loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const config = desktop
        ? await command<OverlayConfiguration>('get_explorer_overlay_config')
        : {
            ...fallback,
            settings: normalizeOverlaySettings(
              await command<OverlaySettings | null>('get_preference', {
                key: 'explorer_overlay_settings',
              }),
            ),
          };
      useExplorerOverlay.setState({
        config: { ...config, settings: normalizeOverlaySettings(config.settings) },
        loaded: true,
        error: '',
      });
    } catch (e) {
      useExplorerOverlay.setState({ error: `Could not load game notifications: ${String(e)}` });
    } finally {
      loading = undefined;
    }
  })();
  return loading;
}
export async function saveExplorerOverlay(patch: Partial<OverlaySettings>) {
  if (useExplorerOverlay.getState().busy) return;
  const settings = normalizeOverlaySettings({
    ...useExplorerOverlay.getState().config.settings,
    ...patch,
  });
  useExplorerOverlay.setState({ busy: true, error: '' });
  try {
    let config: OverlayConfiguration;
    if (desktop)
      config = await command<OverlayConfiguration>('set_explorer_overlay_config', { settings });
    else {
      await command('set_preference', { key: 'explorer_overlay_settings', value: settings });
      config = { ...useExplorerOverlay.getState().config, settings };
    }
    useExplorerOverlay.setState({ config, loaded: true });
  } catch (e) {
    useExplorerOverlay.setState({ error: `Could not save game notifications: ${String(e)}` });
  } finally {
    useExplorerOverlay.setState({ busy: false });
  }
}
export async function testExplorerOverlay() {
  useExplorerOverlay.setState({ busy: true, error: '' });
  try {
    await command('test_explorer_overlay');
  } catch (e) {
    useExplorerOverlay.setState({ error: `Notification preview failed: ${String(e)}` });
  } finally {
    useExplorerOverlay.setState({ busy: false });
  }
}
