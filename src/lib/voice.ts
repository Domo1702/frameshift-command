import { create } from 'zustand';
import { command, desktop } from './bridge';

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
  supported: boolean;
  provider: string;
  settings: VoiceSettings;
  catalog: { voices: InstalledVoice[]; outputs: { id: string; name: string }[] };
  profiles: Partial<
    Record<VoiceCategory, { voice: InstalledVoice; fallback: string | null } | null>
  >;
  error: string | null;
  warning: string | null;
  active: { voice: string; category: string; test: boolean } | null;
  queued: number;
};
export const useVoice = create<{ status: VoiceStatus | null; error: string; pending: boolean }>(
  () => ({ status: null, error: '', pending: false }),
);
let writes = Promise.resolve();
let pending = 0;
export async function loadVoiceStatus() {
  if (!desktop) return;
  try {
    const status = await command<VoiceStatus | null>('voice_status');
    if (!status?.settings) return;
    if (pending) status.settings = useVoice.getState().status?.settings ?? status.settings;
    useVoice.setState({ status });
  } catch (e) {
    useVoice.setState({ error: String(e) });
  }
}
export function configureVoice(settings: VoiceSettings) {
  const state = useVoice.getState();
  if (!state.status) return;
  useVoice.setState({ status: { ...state.status, settings }, pending: true, error: '' });
  pending++;
  writes = writes
    .catch(() => {})
    .then(() => command('voice_configure', { settings }))
    .then(
      () => {},
      (e) => {
        useVoice.setState({ error: `Could not save voice preferences: ${String(e)}` });
      },
    )
    .finally(() => {
      pending--;
      useVoice.setState({ pending: pending > 0 });
      if (!pending) void loadVoiceStatus();
    });
}
export async function voiceAction(
  action: 'voice_test' | 'voice_stop' | 'voice_refresh',
  category?: VoiceCategory,
) {
  try {
    await writes;
    await command(action, category ? { category } : {});
    useVoice.setState({ error: '' });
    await loadVoiceStatus();
  } catch (e) {
    useVoice.setState({ error: String(e) });
  }
}
