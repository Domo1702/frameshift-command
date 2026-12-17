import { create } from 'zustand';
import { command, desktop } from './bridge';
import { serialQueue } from './serial-queue';
import type { NotificationInput } from './notification-core';
import { failureText, localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';

export const voiceCategories = ['hge', 'exobiology', 'mining', 'other'] as const;
export type VoiceCategory = (typeof voiceCategories)[number];
export type VoiceProfile = { voice: string; fallbackVoice?: string; rate: number; volume: number };
export type VoiceSettings = {
  enabled: boolean;
  categories: Record<VoiceCategory, boolean>;
  importantOnly: boolean;
  suppressRepeats: boolean;
  volume: number;
  rate: number;
  output: string;
  profiles: Record<VoiceCategory, VoiceProfile>;
  options: Record<string, boolean>;
};
export type InstalledVoice = { id: string; name: string; gender: string; language: string };
export type VoiceStatus = {
  provider: string;
  settings: VoiceSettings;
  /** The profiles a new install starts with (`Settings::default` in Rust), offered as the recommended voices. */
  defaultProfiles: Record<VoiceCategory, VoiceProfile>;
  catalog: { voices: InstalledVoice[]; outputs: { id: string; name: string }[] };
  /** The OS the app runs on (`windows`, `linux`); only Windows has system voices and outputs. */
  platform: string;
  profiles: Partial<
    Record<
      VoiceCategory,
      {
        voice: InstalledVoice;
        fallback: string | null;
        /** The profile names its default Supertonic voice, not yet installed; automatic speaks until then. */
        awaitingDefault: boolean;
      } | null
    >
  >;
  error: string | null;
  warning: string | null;
  active: { voice: string; category: string; test: boolean } | null;
  queued: number;
};
export const useVoice = create<{ status: VoiceStatus | null; error: string; pending: boolean }>(
  () => ({ status: null, error: '', pending: false }),
);
const writes = serialQueue();
export async function loadVoiceStatus() {
  if (!desktop) return;
  try {
    const status = await command<VoiceStatus | null>('voice_status');
    if (!status?.settings) return;
    if (writes.pending()) status.settings = useVoice.getState().status?.settings ?? status.settings;
    useVoice.setState({ status });
  } catch (e) {
    useVoice.setState({ error: localizedErrorText(translator.engine, e) });
  }
}
export function configureVoice(settings: VoiceSettings) {
  const state = useVoice.getState();
  if (!state.status) return;
  useVoice.setState({ status: { ...state.status, settings }, pending: true, error: '' });
  void writes
    .run('settings', () => command('voice_configure', { settings }))
    .then(
      () => {},
      (e) => {
        useVoice.setState({
          error: failureText(translator.engine, 'errors:storage.voicePreferences', e),
        });
      },
    )
    .finally(() => {
      useVoice.setState({ pending: writes.pending() > 0 });
      if (!writes.pending()) void loadVoiceStatus();
    });
}
export async function voiceAction(
  action: 'voice_test' | 'voice_stop' | 'voice_refresh',
  category?: VoiceCategory,
) {
  try {
    // Queued behind any settings save, so a test or refresh uses the settings just chosen.
    await writes.run('settings', () => command(action, category ? { category } : {}));
    useVoice.setState({ error: '' });
    await loadVoiceStatus();
  } catch (e) {
    useVoice.setState({ error: localizedErrorText(translator.engine, e) });
  }
}

/** Queues a notification to be spoken (voice only, no card); the voice engine reports its own errors. */
export const announce = (event: NotificationInput) => command<void>('voice_enqueue', { event });
