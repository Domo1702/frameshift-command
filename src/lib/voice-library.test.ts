import { describe, it, expect } from 'vitest';
import { filterVoices, withVoiceAssignment, type LibraryVoice } from './voice-library';
const voices: LibraryVoice[] = [
  {
    id: 'windows',
    name: 'Windows choice',
    provider: 'Windows TTS',
    gender: 'Female',
    language: 'English',
    accent: 'British',
    installed: true,
  },
  {
    id: 'kokoro:bm_george',
    name: 'George',
    provider: 'Kokoro',
    gender: 'Male',
    language: 'English',
    accent: 'British',
    installed: false,
  },
  {
    id: 'kokoro:af_heart',
    name: 'Heart',
    provider: 'Kokoro',
    gender: 'Female',
    language: 'English',
    accent: 'American',
    installed: true,
  },
];
describe('local voice library', () => {
  it('combines search and all supported filters', () => {
    expect(
      filterVoices(voices, 'geo', {
        provider: 'Kokoro',
        gender: 'Male',
        language: 'English',
        accent: 'British',
        availability: 'download',
      }),
    ).toEqual([voices[1]]);
    expect(filterVoices(voices, '', { availability: 'installed' })).toHaveLength(2);
    expect(filterVoices(voices, '', { gender: 'Male', availability: 'installed' })).toEqual([]);
  });
  it('preserves the Windows fallback through repeated neural assignments', () => {
    const initial = { voice: 'windows', rate: -1, volume: 70 };
    const assigned = withVoiceAssignment(initial, 'kokoro:bm_george');
    expect(assigned).toEqual({ ...initial, voice: 'kokoro:bm_george', fallbackVoice: 'windows' });
    expect(withVoiceAssignment(assigned, 'kokoro:af_heart').fallbackVoice).toBe('windows');
    expect(initial.voice).toBe('windows');
    expect(withVoiceAssignment(assigned, 'windows').voice).toBe('windows');
  });
  it('retains automatic fallback for migrated default profiles', () => {
    expect(withVoiceAssignment({ voice: '', rate: 0 }, 'kokoro:bf_emma').fallbackVoice).toBe('');
  });
});
