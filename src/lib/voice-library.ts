import { command } from './bridge';
import type { LocalizedMessage } from './generated/LocalizedMessage';
export type LibraryVoice = {
  id: string;
  name: string;
  provider: string;
  language: string;
  accent: string;
  gender: string;
  installed: boolean;
  downloadBytes?: number;
};
export type EngineSettings = {
  threads: number;
  cacheMb: number;
  timeoutSeconds: number;
  fallback: boolean;
  recommendationsDismissed?: boolean;
};
export type LibraryStatus = {
  packId: string;
  installed: boolean;
  present: boolean;
  runtimeUpgradeAvailable: boolean;
  root: string;
  settings: EngineSettings;
  busy: boolean;
  progress: { phase: string; done: number; total: number } | null;
  error: string | null;
  /** `error` for the display language, when the backend has one. */
  errorPresentation?: LocalizedMessage | null;
  voices: LibraryVoice[];
  downloadBytes: number;
  installedBytes: number;
  cacheBytes: number;
  metrics: {
    generationMs?: number;
    peakWorkingSetBytes?: number;
    cacheHit?: boolean;
    success?: boolean;
    residentModel?: boolean;
  } | null;
};
export const loadLibrary = () => command<LibraryStatus | null>('voice_library_status');
export function filterVoices(
  voices: LibraryVoice[],
  search: string,
  filters: Record<string, string>,
) {
  return voices.filter(
    (v) =>
      `${v.name} ${v.provider} ${v.language} ${v.accent}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      Object.entries(filters).every(
        ([key, value]) =>
          !value ||
          (key === 'availability'
            ? (v.installed ? 'installed' : 'download') === value
            : v[key as keyof LibraryVoice] === value),
      ),
  );
}
/** Voices from the managed Supertonic pack; every other voice is a Windows system voice. */
export const supertonicVoicePrefix = 'supertonic:';
export function withVoiceAssignment<T extends { voice: string; fallbackVoice?: string }>(
  profile: T,
  voice: string,
): T & { fallbackVoice?: string } {
  return {
    ...profile,
    voice,
    fallbackVoice: voice.startsWith(supertonicVoicePrefix)
      ? profile.voice.startsWith(supertonicVoicePrefix)
        ? profile.fallbackVoice
        : profile.voice
      : profile.fallbackVoice,
  };
}
export const voiceBytes = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MiB`;
