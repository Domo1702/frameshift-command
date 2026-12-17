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
    id: 'supertonic:GEORGE',
    name: 'George',
    provider: 'Supertonic',
    gender: 'Male',
    language: 'Multilingual',
    accent: '',
    installed: false,
  },
  {
    id: 'supertonic:HEART',
    name: 'Heart',
    provider: 'Supertonic',
    gender: 'Female',
    language: 'Multilingual',
    accent: '',
    installed: true,
  },
];
describe('local voice library', () => {
  it('combines search and all supported filters', () => {
    expect(
      filterVoices(voices, 'geo', {
        provider: 'Supertonic',
        gender: 'Male',
        language: 'Multilingual',
        availability: 'download',
      }),
    ).toEqual([voices[1]]);
    expect(filterVoices(voices, '', { availability: 'installed' })).toHaveLength(2);
    expect(filterVoices(voices, '', { gender: 'Male', availability: 'installed' })).toEqual([]);
  });
  it('preserves the Windows fallback through repeated neural assignments', () => {
    const initial = { voice: 'windows', rate: -1, volume: 70 };
    const assigned = withVoiceAssignment(initial, 'supertonic:GEORGE');
    expect(assigned).toEqual({ ...initial, voice: 'supertonic:GEORGE', fallbackVoice: 'windows' });
    expect(withVoiceAssignment(assigned, 'supertonic:HEART').fallbackVoice).toBe('windows');
    expect(initial.voice).toBe('windows');
    expect(withVoiceAssignment(assigned, 'windows').voice).toBe('windows');
  });
  it('retains automatic fallback for migrated default profiles', () => {
    expect(withVoiceAssignment({ voice: '', rate: 0 }, 'supertonic:EMMA').fallbackVoice).toBe('');
  });
});
